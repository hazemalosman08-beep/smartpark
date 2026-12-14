// Event-driven active tracking: PTZ cameras follow each car from the gate to
// its space, confirm the space, then go back to other work. The parked car
// is not watched after that; periodic verification (ptzScheduler) covers it.
//
// Tasks (one per gate tag):
//   pending    waiting for a camera (simultaneous arrivals queue here)
//   tracking   a camera is following it (lastPos, velocity)
//   confirming the car stopped in a space; a zoomed look checks car + identity
//   lost       not seen for a while (occlusion, camera moved, handoff failed,
//              no camera free): its likely spaces are predicted and searched
//   done       confirmed in a space (or departed / given up): task deleted
//
// Two ways to use the cameras:
//   "lock"  one car per camera (a camera follows one car closely)
//   "multi" a camera keeps every car that fits one wide view (enough pixels
//           for tracking, not for reading spaces), so one camera can follow
//           several cars at once
//
// The tracker decides which camera follows which car and where it points;
// the host (simulator, or a real camera bridge) says what each camera saw:
//   step(now, sense) with sense(cam, task) -> { seen, pos }
// and performs the looks the tracker asks for (returned actions):
//   { type: "confirm", cam, task, spaceIndex }  -> host calls confirmResult()
//   { type: "search", cam, task, view }         -> host reads the view's spaces
//                                                  (with fingerprints) and calls
//                                                  found() if the car is seen moving
// Angles in degrees, distances in metres, times in seconds.
import { carPixels, moveTime } from "./ptzScheduler.js";
import { similarity } from "./appearance.js";

const DEG = Math.PI / 180;
const wrap = (a) => ((a + 540) % 360) - 180;

export const TRACK_DEFAULTS = {
  mode: "multi",
  maxPerCam: 8, // multi: cars one camera keeps at most
  trackMinPx: 16, // car height in the picture needed to follow it (less than to read a space)
  minAreaVis: 0.12, // a camera can't follow cars through areas it hardly sees
  lostAfterSec: 6, // unseen this long: lost
  stillSec: 6, // stopped this long inside a space: parked
  speedMax: 7, // m/s, for predicting where a lost car can be
  pendingMaxSec: 12, // a new car no camera picked up by then is treated as lost near the gate
  giveUpSec: 1500, // lost this long: stop searching (periodic checks and the exit camera take over)
  handoffOk: 0.95, // a handoff between cameras keeps the car
  repointLoss: 0.02, // lock mode: chance to lose the car each time the camera re-aims
  minVerifyCams: 0, // cameras kept for periodic verification whatever the load
  trackShareMax: 0.67, // at most this share of the cameras follow cars at once (dynamic priority vs verification)
  searchEverySec: 15, // a lost car's zones are searched at most this often
  searchShare: 0.25, // at most this share of camera time on searches (the rest stays with periodic verification)
  unlocatedWaitSec: 120, // a car seen gone from its space: searched only if it hasn't left by the gate by then
  continuity: 6, // prior weight of the followed tag at the confirming look
  confirmPosterior: 0.85, // identity confirmed at or above this
  countFrom: 0, // statistics only for cars that arrived from this time (warm-up)
  otherScore: 0.08, otherPrior: 2, // "a car we don't know": what a non-match scores
};

export function createVehicleTracker({ cams, spaces, engine, visibility, rand = Math.random, options = {} }) {
  const O = { ...TRACK_DEFAULTS, ...options };
  const tags = engine.tags;
  const tasks = new Map(); // tagId -> task
  const camState = new Map(cams.map((c) => [c.id, { tasks: new Set(), pointing: null, blindUntil: 0, searchUntil: 0 }]));
  const n = spaces.length;
  // grid of spaces for nearest-space lookups
  const cell = 12, grid = new Map();
  spaces.forEach((s, i) => { const k = `${Math.floor(s.x / cell)},${Math.floor(s.y / cell)}`; if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });
  const nearSpaces = (p, r) => {
    const out = [];
    if ((2 * r) / cell > 12) { for (let i = 0; i < n; i += 1) if (Math.hypot(spaces[i].x - p.x, spaces[i].y - p.y) <= r) out.push(i); return out; }
    for (let gx = Math.floor((p.x - r) / cell); gx <= Math.floor((p.x + r) / cell); gx += 1) for (let gy = Math.floor((p.y - r) / cell); gy <= Math.floor((p.y + r) / cell); gy += 1) {
      for (const i of grid.get(`${gx},${gy}`) || []) if (Math.hypot(spaces[i].x - p.x, spaces[i].y - p.y) <= r) out.push(i);
    }
    return out;
  };
  const nearestSpace = (p) => { let b = -1, bd = Infinity; for (const i of nearSpaces(p, 6)) { const d = Math.hypot(spaces[i].x - p.x, spaces[i].y - p.y); if (d < bd) { bd = d; b = i; } } return { i: b, d: bd }; };

  const stats = {
    tasks: 0, gateTasks: 0, lostGate: 0, relocated: 0, confirmed: 0, confirmedDirect: 0, lost: 0, lostReasons: {}, reacquired: 0, gaveUp: 0, departed: 0,
    handoffs: 0, handoffFails: 0, idRecovered: 0, lowIdConfirms: 0, confirmTimes: [], pendingWait: [], maxPending: 0, maxActive: 0, maxLost: 0,
    camSec: { track: 0, search: 0, confirm: 0 }, camSecTotal: 0,
    lostSet: new WeakSet(), // gate tasks lost at least once (counted)
  };
  const log = [];
  const counts = (t) => t.since >= O.countFrom;
  const note = (e) => { log.push(e); if (log.length > 200) log.shift(); };

  // ---- geometry ----
  const bearing = (c, p) => Math.atan2(p.y - c.y, p.x - c.x) / DEG;
  const pxAt = (c, p, z) => carPixels(c, Math.hypot(p.x - c.x, p.y - c.y), z);
  const areaVis = (c, p) => { const { i } = nearestSpace(p); return i < 0 ? 0.6 : 0.35 + 0.65 * visibility(c, spaces[i]); };
  const zoomNeed = (c, p) => O.trackMinPx / Math.max(1e-6, pxAt(c, p, 1));
  const hfAt = (c, z) => (2 * Math.atan(Math.tan((c.hfov1 * DEG) / 2) / z)) / DEG;
  const canTrack = (c, p) => !c.failed && zoomNeed(c, p) <= c.maxZoom && areaVis(c, p) >= O.minAreaVis;
  /** A pointing that keeps all positions in view, or null if they don't fit. */
  function fitView(c, pts) {
    if (!pts.length) return null;
    let z = 1;
    for (const p of pts) z = Math.max(z, zoomNeed(c, p));
    if (z > c.maxZoom) return null;
    const bs = pts.map((p) => bearing(c, p));
    const b0 = bs[0];
    const rel = bs.map((b) => wrap(b - b0));
    const lo = Math.min(...rel), hi = Math.max(...rel);
    if (hi - lo > 0.8 * hfAt(c, z)) return null;
    return { pan: wrap(b0 + (lo + hi) / 2), tilt: 45, zoom: z, hf: hfAt(c, z) };
  }
  const predicted = (t, now) => {
    const dt = Math.min(4, now - t.at);
    return { x: t.pos.x + t.vel.x * dt, y: t.pos.y + t.vel.y * dt };
  };

  /** A camera other than `except` that can take a car at p now. */
  function takerFor(p, now, except) {
    if (O.mode === "multi") {
      for (const k of cams) {
        const cs = camState.get(k.id);
        if (k === except || k.failed || !cs.tasks.size || cs.tasks.size >= O.maxPerCam || cs.searchUntil > now || !canTrack(k, p)) continue;
        if (fitView(k, [p, ...[...cs.tasks].map((id) => tasks.get(id)).filter(Boolean).map((x) => predicted(x, now))])) return k;
      }
    }
    return freeCams(now).find((k) => k !== except && canTrack(k, p)) || null;
  }

  // ---- task lifecycle ----
  function arrival({ tagId, at, pos }) {
    if (!tagId || tasks.has(tagId)) return null;
    const t = { tagId, state: "pending", cam: null, pos: { ...pos }, vel: { x: 0, y: 0 }, at, since: at, stillSince: null, lostAt: null, lastSearch: -Infinity, via: "gate" };
    tasks.set(tagId, t);
    if (at >= O.countFrom) stats.tasks += 1;
    return t;
  }
  function detach(t) {
    if (t.cam) { const cs = camState.get(t.cam.id); cs?.tasks.delete(t.tagId); if (cs && !cs.tasks.size && cs.searchUntil <= t.at) release(t.cam); }
    t.cam = null;
  }
  function release(c) { c.tracking = false; const cs = camState.get(c.id); if (cs) cs.pointing = null; }
  function hold(c) { c.tracking = true; }
  function lose(t, now, why) {
    detach(t);
    t.state = "lost"; t.lostAt = now; t.lastSearch = -Infinity;
    if (counts(t)) { stats.lost += 1; if (t.via === "gate" && !stats.lostSet.has(t)) { stats.lostGate += 1; stats.lostSet.add(t); } stats.lostReasons[why] = (stats.lostReasons[why] || 0) + 1; }
    if (t.via === "gate") t.wasLost = true;
    note({ type: "track-lost", at: now, tag: t.tagId, why });
  }
  function finish(t, now, how, spaceIndex = null) {
    detach(t);
    tasks.delete(t.tagId);
    if (counts(t)) { if (how === "departed") stats.departed += 1; else if (how === "gave-up") stats.gaveUp += 1; }
    note({ type: `track-${how}`, at: now, tag: t.tagId, space: spaceIndex != null ? spaces[spaceIndex].id : null });
  }
  function attach(t, c, now) {
    const cs = camState.get(c.id);
    cs.tasks.add(t.tagId);
    t.cam = c; t.state = "tracking"; t.at = Math.max(t.at, now - 1);
    hold(c);
  }

  // Cameras free for tracking: not following anything, done with their last
  // look, and above the verification reserve.
  function freeCams(now) {
    const busy = cams.filter((c) => !c.failed && (camState.get(c.id).tasks.size || camState.get(c.id).searchUntil > now)).length;
    const live = cams.filter((c) => !c.failed).length;
    const room = Math.min(live - O.minVerifyCams, Math.max(1, Math.floor(live * O.trackShareMax))) - busy;
    if (room <= 0) return [];
    return cams.filter((c) => !c.failed && !camState.get(c.id).tasks.size && camState.get(c.id).searchUntil <= now && c.busyUntil <= now).slice(0, room);
  }

  /** Where a lost car probably is: spaces with weights (sum 1), likely ones first. */
  function predict(t, now) {
    if (t.pred && now - t.pred.at < 5) return t.pred.out;
    const out = predictNow(t, now);
    t.pred = { at: now, out };
    return out;
  }
  function predictNow(t, now) {
    const el = now - t.lostAt + (t.lostAt - t.at);
    const reach = Math.min(250, 15 + O.speedMax * el);
    const sp = Math.hypot(t.vel.x, t.vel.y);
    const out = [];
    let sum = 0;
    for (const i of nearSpaces(t.pos, reach)) {
      const s = spaces[i];
      const pFree = 1 - engine.pNow(s.id, now);
      const dx = s.x - t.pos.x, dy = s.y - t.pos.y, d = Math.hypot(dx, dy);
      const dir = sp > 0.5 && d > 1 ? 1 + 1.5 * Math.max(0, (dx * t.vel.x + dy * t.vel.y) / (d * sp)) : 1;
      // recently taken spaces (the car may already be there) count as much as free ones
      const raw = engine.raw(s.id);
      const fresh = raw && raw.obsAt > t.lostAt - 5 && engine.pNow(s.id, now) > 0.5 && !raw.tagId ? 2.5 : 0;
      const w = (pFree + fresh) * dir * Math.exp(-d / Math.max(20, reach / 2));
      if (w > 0) { out.push({ i, w }); sum += w; }
    }
    for (const o of out) o.w /= sum || 1;
    return out.sort((a, b) => b.w - a.w);
  }
  /** Extra scheduler priority for the spaces where lost cars may have parked. */
  function extraWeights(now) {
    const m = new Map();
    for (const t of tasks.values()) {
      if (t.state !== "lost") continue;
      for (const { i, w } of predict(t, now).slice(0, 40)) m.set(i, (m.get(i) || 0) + 30 * w);
    }
    return m;
  }

  // ---- the loop ----
  function step(now, sense) {
    const actions = [];
    // 1. cars being followed
    for (const c of cams) {
      const cs = camState.get(c.id);
      if (!cs.tasks.size) continue;
      if (c.failed) { for (const id of [...cs.tasks]) { const t = tasks.get(id); if (t) lose(t, now, "camera-failed"); } continue; }
      stats.camSec.track += 1;
      if (cs.blindUntil > now) continue; // re-aiming or zoomed in to confirm
      const list = [...cs.tasks].map((id) => tasks.get(id)).filter(Boolean);
      for (const t of list) {
        if (!tags.get(t.tagId)) { finish(t, now, "departed"); continue; }
        const r = sense(c, t);
        if (r?.seen) {
          const dt = Math.max(1, now - t.at);
          const v = { x: (r.pos.x - t.pos.x) / dt, y: (r.pos.y - t.pos.y) / dt };
          t.vel = { x: 0.5 * t.vel.x + 0.5 * v.x, y: 0.5 * t.vel.y + 0.5 * v.y };
          t.pos = { ...r.pos }; t.at = now;
          const moving = Math.hypot(t.vel.x, t.vel.y) > 0.8;
          if (moving) t.stillSince = null; else t.stillSince ??= now;
        } else if (now - t.at >= O.lostAfterSec) { lose(t, now, "occluded"); continue; }
        // stopped in a space long enough: zoom in and confirm
        if (t.stillSince != null && now - t.stillSince >= O.stillSec) {
          const { i, d } = nearestSpace(t.pos);
          if (i >= 0 && d < 2.5) {
            const view = { pan: bearing(c, spaces[i]), tilt: 45, zoom: Math.min(c.maxZoom, Math.max(1, (c.minCarPx || 30) / Math.max(1e-6, pxAt(c, spaces[i], 1)))) };
            const mt = moveTime(c, cs.pointing || c.at, view);
            cs.blindUntil = now + mt.total;
            stats.camSec.confirm += mt.total;
            t.state = "confirming";
            actions.push({ type: "confirm", cam: c, task: t, spaceIndex: i, readyAt: now + mt.ready, doneAt: now + mt.total });
            cs.tasks.delete(t.tagId); t.cam = null; // the camera is free of this car once the look is done
            continue;
          }
        }
        // can this camera keep it? otherwise hand it over
        const p = predicted(t, now);
        if (!canTrack(c, p)) {
          const to = takerFor(p, now, c);
          if (to && rand() < O.handoffOk) { cs.tasks.delete(t.tagId); attach(t, to, now); stats.handoffs += 1; note({ type: "handoff", at: now, tag: t.tagId, from: c.id, to: to.id }); }
          else { if (to) stats.handoffFails += 1; lose(t, now, to ? "handoff" : "out-of-view"); }
        }
      }
      // aim: lock follows its car, multi keeps everyone in one view
      const still = [...cs.tasks].map((id) => tasks.get(id)).filter(Boolean);
      if (!still.length) { if (cs.blindUntil <= now) release(c); continue; }
      const pts = still.map((t) => predicted(t, now));
      let view = fitView(c, pts);
      while (!view && still.length > 1) {
        // they spread apart: keep the cars that fit, hand the farthest on
        const far = still.pop();
        cs.tasks.delete(far.tagId);
        const fp = predicted(far, now);
        const to = takerFor(fp, now, c);
        if (to && rand() < O.handoffOk) { attach(far, to, now); stats.handoffs += 1; } else { far.cam = null; lose(far, now, "competing-tasks"); }
        view = fitView(c, still.map((t) => predicted(t, now)));
      }
      if (!view) continue;
      const prev = cs.pointing;
      if (!prev || Math.abs(wrap(view.pan - prev.pan)) > prev.hf * 0.3 || Math.abs(Math.log(view.zoom / prev.zoom)) > 0.4) {
        if (prev) {
          const mt = moveTime(c, prev, view);
          cs.blindUntil = now + mt.travel + c.settleSec;
          if (O.mode === "lock" && rand() < O.repointLoss) { const t = still[0]; lose(t, now, "camera-move"); }
        }
        cs.pointing = view; c.at = { pan: view.pan, tilt: view.tilt, zoom: view.zoom };
      }
    }

    // 2. new cars waiting for a camera (simultaneous arrivals)
    const pending = [...tasks.values()].filter((t) => t.state === "pending").sort((a, b) => a.since - b.since);
    let free = freeCams(now);
    for (const t of pending) {
      if (!tags.get(t.tagId)) { finish(t, now, "departed"); continue; }
      const p = t.pos;
      let c = null;
      if (O.mode === "multi") {
        // join a camera already following cars, if it still fits
        for (const k of cams) {
          const cs = camState.get(k.id);
          if (!cs.tasks.size || cs.tasks.size >= O.maxPerCam || k.failed || cs.searchUntil > now || !canTrack(k, p)) continue;
          if (fitView(k, [p, ...[...cs.tasks].map((id) => tasks.get(id)).filter(Boolean).map((x) => predicted(x, now))])) { c = k; break; }
        }
      }
      if (!c) {
        const i = free.findIndex((k) => canTrack(k, p));
        if (i >= 0) { c = free[i]; free.splice(i, 1); }
      }
      if (c) {
        // acquiring a car that already drove off from the gate: it must still be near where we expect it
        const r = sense(c, t);
        if (r?.seen) { attach(t, c, now); t.pos = { ...r.pos }; if (counts(t)) stats.pendingWait.push(now - t.since); continue; }
        if (!camState.get(c.id).tasks.size) free.push(c);
      }
      if (now - t.since >= O.pendingMaxSec) { t.at = t.since; lose(t, now, "no-camera"); }
    }

    // 3. lost cars: placed by any look since? else search their likely spaces
    for (const t of tasks.values()) {
      if (t.state !== "lost") continue;
      const tag = tags.get(t.tagId);
      if (!tag) { finish(t, now, "departed"); continue; }
      if (tag.confirmedSpace && tag.lastSeenAt >= t.lostAt) {
        if (counts(t)) { if (t.via === "gate") { if (!t.reacq && stats.lostSet.has(t)) stats.reacquired += 1; } else stats.relocated += 1; stats.confirmed += 1; }
        const i = spaces.findIndex((s) => s.id === tag.confirmedSpace);
        finish(t, now, "reacquired", i);
        continue;
      }
      if (now - t.lostAt > O.giveUpSec) { finish(t, now, "gave-up"); continue; }
    }
    stats.camSecTotal += cams.filter((c) => !c.failed).length;
    free = stats.camSec.search < O.searchShare * stats.camSecTotal ? freeCams(now) : [];
    const lost = [...tasks.values()].filter((t) => t.state === "lost" && now - t.lastSearch >= O.searchEverySec).sort((a, b) => a.lastSearch - b.lastSearch);
    for (const t of lost) {
      if (!free.length) break;
      const pred = predict(t, now);
      if (!pred.length) continue;
      const wOf = new Map(pred.slice(0, 60).map((o) => [o.i, o.w]));
      let best = null;
      for (const c of free) for (const v of c.views) {
        let val = 0;
        for (const s of v.spaces) val += (wOf.get(s.i) || 0) * s.vis;
        // a moving car can also be spotted in the view
        const score = val / moveTime(c, c.at, v).total;
        if (val > 0 && (!best || score > best.score)) best = { c, v, score, val };
      }
      if (!best) continue;
      const mt = moveTime(best.c, best.c.at, best.v);
      const cs = camState.get(best.c.id);
      cs.searchUntil = now + mt.total; hold(best.c);
      best.c.at = { pan: best.v.pan, tilt: best.v.tilt, zoom: best.v.zoom };
      stats.camSec.search += mt.total;
      t.lastSearch = now;
      free.splice(free.indexOf(best.c), 1);
      actions.push({ type: "search", cam: best.c, task: t, view: best.v, readyAt: now + mt.ready, doneAt: now + mt.total });
    }
    // cameras whose search is over go back to the scheduler
    for (const c of cams) { const cs = camState.get(c.id); if (c.tracking && !cs.tasks.size && cs.searchUntil <= now && cs.blindUntil <= now) release(c); }

    // 4. cars seen leaving a space they were tied to (moved or leaving): find them
    if (now % 10 === 0) for (const tag of tags.list()) {
      if (tag.status === "unlocated" && !tasks.has(tag.id) && tag.lastPosition && now - tag.lastSeenAt >= O.unlocatedWaitSec && now - tag.lastSeenAt < 600 && !tag.searched) {
        tag.searched = true;
        const t = arrival({ tagId: tag.id, at: now, pos: tag.lastPosition });
        if (t) { t.via = "unlocated"; t.at = tag.lastSeenAt; t.state = "lost"; t.lostAt = now; t.lastSearch = -Infinity; }
      }
    }
    let active = 0, lostN = 0, pend = 0;
    for (const t of tasks.values()) { if (t.state === "tracking" || t.state === "confirming") active += 1; else if (t.state === "lost") lostN += 1; else if (t.state === "pending") pend += 1; }
    stats.maxActive = Math.max(stats.maxActive, active); stats.maxLost = Math.max(stats.maxLost, lostN); stats.maxPending = Math.max(stats.maxPending, pend);
    return actions;
  }

  /**
   * The zoomed look at the space a followed car stopped in. fingerprint: what
   * the camera saw there (null: no car seen). Identity: the followed tag
   * (continuity prior) against the other cars being followed or lost nearby;
   * a better match to one of them means the two were swapped on the way.
   */
  function confirmResult(t, spaceIndex, fingerprint, now, { readable = true } = {}) {
    if (!tasks.has(t.tagId)) return null;
    const id = spaces[spaceIndex].id;
    if (!fingerprint) {
      // nothing readable there (hidden at that moment, or the car had not really stopped): look for it again around here
      const why = readable === false ? "confirm-unreadable" : "confirm-empty";
      t.state = "lost"; t.lostAt = now; t.lastSearch = -Infinity; t.pos = { x: spaces[spaceIndex].x, y: spaces[spaceIndex].y }; t.vel = { x: 0, y: 0 };
      if (counts(t)) { stats.lost += 1; if (t.via === "gate" && !stats.lostSet.has(t)) { stats.lostGate += 1; stats.lostSet.add(t); } stats.lostReasons[why] = (stats.lostReasons[why] || 0) + 1; }
      if (t.via === "gate") t.wasLost = true;
      return { ok: false };
    }
    const cands = [];
    const own = tags.get(t.tagId);
    if (!own) { finish(t, now, "departed"); return { ok: false }; }
    cands.push({ id: own.id, s: own.fingerprint ? similarity(fingerprint, own.fingerprint) : 0.3, prior: O.continuity });
    for (const o of tasks.values()) {
      // swap partners: cars followed (or just lost) close to this one in the last minute
      if (o === t || o.via !== "gate" || (o.state !== "tracking" && o.state !== "confirming" && !(o.state === "lost" && now - o.lostAt < 60))) continue;
      if (Math.hypot(o.pos.x - t.pos.x, o.pos.y - t.pos.y) > 40) continue;
      const tg = tags.get(o.tagId);
      if (tg?.fingerprint) cands.push({ id: tg.id, s: similarity(fingerprint, tg.fingerprint), prior: 1 });
    }
    // the car already tied to this space, and "some other car" (untagged, or one we don't follow)
    const here = engine.raw(id)?.tagId;
    const ht = here && here !== own.id && tags.get(here);
    if (ht?.fingerprint && !cands.some((c) => c.id === ht.id)) cands.push({ id: ht.id, s: similarity(fingerprint, ht.fingerprint), prior: 2, parked: true });
    cands.push({ id: null, s: O.otherScore, prior: O.otherPrior });
    let sum = 0;
    for (const c of cands) { c.w = c.prior * Math.max(1e-6, c.s) ** 3; sum += c.w; }
    cands.sort((a, b) => b.w - a.w);
    const top = cands[0], post = top.w / sum;
    if (top.parked && post >= O.confirmPosterior) {
      // the car that was already parked here: ours stopped next to it, or drove past
      t.state = "lost"; t.lostAt = now; t.lastSearch = -Infinity; t.vel = { x: 0, y: 0 };
      stats.lostReasons["stopped-near"] = (stats.lostReasons["stopped-near"] || 0) + 1;
      return { ok: false };
    }
    if (post < O.confirmPosterior || top.id == null) {
      // the space is taken (the engine already has the reading), but whose car is unclear
      if (counts(t)) stats.lowIdConfirms += 1;
      t.state = "lost"; t.lostAt = now; t.lastSearch = now; t.pos = { x: spaces[spaceIndex].x, y: spaces[spaceIndex].y }; t.vel = { x: 0, y: 0 };
      note({ type: "track-low-id", at: now, tag: t.tagId, space: id, posterior: +post.toFixed(2) });
      return { ok: false, lowId: true };
    }
    if (top.id !== t.tagId) {
      // swapped with another followed car: this car is `top`; the other task follows ours
      const other = tasks.get(top.id);
      if (counts(t)) stats.idRecovered += 1;
      if (other) other.via = "gate";
      note({ type: "track-id-recovered", at: now, tag: top.id, was: t.tagId, space: id });
      engine.trackedPark({ tagId: top.id, spaceId: id, at: now, conf: post, fingerprint });
      if (other) { tasks.delete(top.id); other.tagId = t.tagId; tasks.set(t.tagId, other); } else tasks.delete(t.tagId);
      if (counts(t)) stats.confirmed += 1;
      if (other?.cam) { const cs = camState.get(other.cam.id); cs.tasks.delete(top.id); cs.tasks.add(t.tagId); }
      return { ok: true, tagId: top.id, recovered: true };
    }
    engine.trackedPark({ tagId: t.tagId, spaceId: id, at: now, conf: post, fingerprint });
    if (counts(t)) { stats.confirmed += 1; stats.confirmedDirect += 1; }
    finish(t, now, "confirmed", spaceIndex);
    return { ok: true, tagId: t.tagId };
  }

  /** A searching camera saw the lost car still driving: follow it again. */
  function found(t, pos, now, cam) {
    if (!tasks.has(t.tagId) || t.state !== "lost") return false;
    t.pos = { ...pos }; t.at = now; t.stillSince = null;
    const cs = camState.get(cam.id);
    cs.searchUntil = 0;
    attach(t, cam, now);
    if (t.via === "gate" && !t.reacq) { if (counts(t) && stats.lostSet.has(t)) stats.reacquired += 1; t.reacq = true; }
    note({ type: "track-reacquired-moving", at: now, tag: t.tagId });
    return true;
  }

  return {
    arrival, step, confirmResult, found, extraWeights, predict, tasks, stats, log, options: O,
    camState: (id) => camState.get(id),
    list: () => [...tasks.values()],
  };
}
