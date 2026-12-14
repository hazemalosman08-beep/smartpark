// PTZ cameras: where each one should look next.
//
// 1. planViews(): for one camera, a set of "views" (pan, tilt, zoom) that
//    together read every space it can, each space at the lowest zoom that
//    makes a parked car at least `minCarPx` tall in the picture.
// 2. createPtzScheduler(): each time a camera is free it picks the view with
//    the most useful information per second:
//        value(view) = sum over its spaces of  visibility * priority
//        cost(view)  = time to pan/tilt/zoom there + settle + capture + processing
//    Priority of a space (see `weights`): a driver is heading to it or choosing
//    it; the engine asked for a look (conflicts, unsure exits, count gaps,
//    moved cars); uncertainty; age of the last look; turnover; new cars still
//    looking for a space; a weakly identified car. A space not looked at for
//    `maxAgeSec` gets a priority that keeps growing, so nothing is ignored for
//    long. Spaces another camera is about to look at count for little, so
//    cameras spread out instead of looking at the same rows.
// Angles in degrees, distances in metres, times in seconds.

const DEG = Math.PI / 180;
const wrap = (a) => ((a + 540) % 360) - 180;
const entropy = (p) => (p <= 0 || p >= 1 ? 0 : -(p * Math.log2(p) + (1 - p) * Math.log2(1 - p)));

export const DEFAULT_PTZ = {
  panSpeed: 100, // deg/s (typical PTZ preset speeds: 100-400 deg/s; slower when zoomed in)
  tiltSpeed: 60,
  zoomFullSec: 3.5, // 1x to max zoom
  settleSec: 0.6, // stop shaking, focus, exposure
  captureSec: 0.4, // frames for the detector
  processSec: 0.5, // detector + re-identification
  hfov1: 60, // degrees at 1x
  maxZoom: 30,
  res: { w: 3840, h: 2160 },
  minCarPx: 40, // car height in the picture for a reliable reading
};

/** Picture height (px) of a car at ground range d (m) from a camera h m up, at zoom z. */
export function carPixels(cam, d, z) {
  const fx = (cam.res.w / 2) / Math.tan((cam.hfov1 * DEG) / 2) * z;
  const range = Math.hypot(d, cam.h), e = Math.atan2(cam.h, d);
  const apparent = 1.5 * Math.cos(e) + 4.7 * Math.sin(e) * 0.5; // side height + part of the roof seen from above
  return (fx * apparent) / range;
}

/**
 * Views for one camera over `spaces` [{ id, x, y }]. visibility(cam, space) ->
 * 0..1 (occlusion by parked cars, trees...). Returns
 * [{ pan, tilt, zoom, spaces: [{ id, i, vis }] }] (i: index in `spaces`).
 */
export function planViews(camIn, spaces, { visibility = () => 1, minVis = 0.05 } = {}) {
  const cam = { ...DEFAULT_PTZ, ...camIn };
  const aspect = cam.res.h / cam.res.w;
  const items = [];
  spaces.forEach((s, i) => {
    const dx = s.x - cam.x, dy = s.y - cam.y, d = Math.hypot(dx, dy);
    if (d < 1) return;
    const need = cam.minCarPx / carPixels(cam, d, 1);
    if (need > cam.maxZoom) return;
    const vis = visibility(cam, s);
    if (vis < minVis) return;
    items.push({ id: s.id, i, bearing: Math.atan2(dy, dx) / DEG, dep: Math.atan2(cam.h, d) / DEG, need: Math.max(1, need), vis, d });
  });
  // zoom steps x1.6
  const steps = [];
  for (let z = 1; z <= cam.maxZoom * 1.0001; z *= 1.6) steps.push(Math.min(z, cam.maxZoom));
  if (steps[steps.length - 1] < cam.maxZoom) steps.push(cam.maxZoom);
  const views = [];
  let prev = 0;
  for (const z of steps) {
    const band = items.filter((t) => t.need > prev && t.need <= z).sort((a, b) => a.bearing - b.bearing);
    prev = z;
    if (!band.length) continue;
    const hf = 2 * Math.atan(Math.tan((cam.hfov1 * DEG) / 2) / z) / DEG;
    const vf = 2 * Math.atan(Math.tan((cam.hfov1 * DEG) / 2) * aspect / z) / DEG;
    const left = new Set(band);
    while (left.size) {
      // start at the lowest bearing left; take what fits in the frame
      const first = [...left].reduce((a, b) => (a.bearing < b.bearing ? a : b));
      const win = [...left].filter((t) => wrap(t.bearing - first.bearing) >= 0 && wrap(t.bearing - first.bearing) <= hf * 0.9);
      const deps = win.map((t) => t.dep).sort((a, b) => a - b);
      const mid = deps[Math.floor(deps.length / 2)];
      const inFrame = win.filter((t) => Math.abs(t.dep - mid) <= vf * 0.45);
      const take = inFrame.length ? inFrame : [first];
      for (const t of take) left.delete(t);
      const pan = first.bearing + Math.min(hf * 0.45, wrap(take[take.length - 1].bearing - first.bearing) / 2);
      views.push({ pan: wrap(pan), tilt: mid, zoom: z, hf, vf, primary: take.map((t) => t.i) });
    }
  }
  // every space each view can read (not just the ones it was made for)
  for (const v of views) {
    v.spaces = items.filter((t) => t.need <= v.zoom && t.need >= v.zoom / 4 && Math.abs(wrap(t.bearing - v.pan)) <= v.hf / 2 && Math.abs(t.dep - v.tilt) <= v.vf / 2)
      .map((t) => ({ id: t.id, i: t.i, vis: t.vis }));
  }
  return views.filter((v) => v.spaces.length);
}

/** Seconds to go from one pointing to another, then settle, capture and process. */
export function moveTime(cam, from, to) {
  const c = { ...DEFAULT_PTZ, ...cam };
  const zoomT = (Math.abs(Math.log(to.zoom / from.zoom)) / Math.log(c.maxZoom)) * c.zoomFullSec;
  // pan speed drops when zoomed in (cameras slow down so the picture can be followed)
  const panT = Math.abs(wrap(to.pan - from.pan)) / c.panSpeed;
  const tiltT = Math.abs(to.tilt - from.tilt) / c.tiltSpeed;
  const travel = Math.max(panT, tiltT, zoomT);
  return { travel, total: travel + c.settleSec + c.captureSec + c.processSec, ready: travel + c.settleSec + c.captureSec };
}

export const DEFAULT_WEIGHTS = {
  requested: 12, // a driver's chosen / candidate space
  uncertainty: 2, // x binary entropy of p
  age: 1, // x min(3, age / ageTau)
  ageTau: 600,
  turnover: 1.5, // zone turnover share
  arriving: 15, // spread over free-looking spaces, per car still looking for a space
  lowId: 1.5,
  claimedFactor: 0.15, // another camera will look at it first
  maxAgeSec: 1200, // after this, priority grows without bound
  starve: 4,
};

/**
 * cameras: [{ id, x, y, h, ...DEFAULT_PTZ overrides, failed? }]
 * spaces: [{ id, x, y, zone }] (same order everywhere)
 * engine: createOccupancyEngine()
 */
export function createPtzScheduler({ cameras, spaces, engine, visibility, weights = {}, extraWeights = null, policy = "priority" }) {
  const W = { ...DEFAULT_WEIGHTS, ...weights };
  const cams = cameras.map((c) => {
    const full = { ...DEFAULT_PTZ, ...c };
    return { ...full, views: planViews(full, spaces, { visibility }), at: { pan: 0, tilt: 45, zoom: 1 }, busyUntil: 0, plan: null };
  });
  const n = spaces.length;
  const coveredBy = new Array(n).fill(0);
  for (const c of cams) { const seen = new Set(); for (const v of c.views) for (const s of v.spaces) seen.add(s.i); for (const i of seen) coveredBy[i] += 1; }
  const claim = new Float64Array(n).fill(-Infinity); // until when another camera has it
  const zoneOf = spaces.map((s) => s.zone ?? "lot");
  let weightsAt = -1, w = new Float64Array(n);

  // Priorities change slowly: recomputed at most every 2 s (claims between
  // cameras are applied separately, in choose()).
  function computeWeights(now) {
    if (weightsAt >= 0 && now - weightsAt < 2) return w;
    weightsAt = now;
    const verify = engine.verifyRequests(), req = engine.requested();
    const zones = new Map();
    for (const z of engine.zoneSummary(now)) zones.set(z.zone, z.turnover / Math.max(1, z.spaces));
    // cars that came in and are not yet seen parked
    let arriving = 0;
    if (engine.tags) for (const t of engine.tags.list()) if ((t.status === "arriving" || t.status === "assigned" || t.status === "unlocated") && now - t.enteredAt < 1800) arriving += 1;
    let freeMass = 0;
    const p = new Float64Array(n);
    for (let i = 0; i < n; i += 1) { p[i] = engine.pNow(spaces[i].id, now); freeMass += 1 - p[i]; }
    for (let i = 0; i < n; i += 1) {
      const id = spaces[i].id, raw = engine.raw(id);
      const age = now - (Number.isFinite(raw.obsAt) ? raw.obsAt : -1e6);
      let x = W.uncertainty * entropy(p[i]) + W.age * Math.min(3, age / W.ageTau);
      if (age > W.maxAgeSec) x += W.starve * (1 + (age - W.maxAgeSec) / W.maxAgeSec) ** 2;
      const r = req.get(id);
      if (r && r.until > now) x += W.requested;
      const v = verify.get(id);
      if (v) x += v.weight;
      x += W.turnover * (zones.get(zoneOf[i]) || 0);
      if (arriving && freeMass > 0) x += W.arriving * arriving * (1 - p[i]) / freeMass * Math.min(20, freeMass);
      if (raw.tagId && engine.tags) { const t = engine.tags.get(raw.tagId); if (t && t.idConfidence < 0.5) x += W.lowId; }
      w[i] = x;
    }
    if (extraWeights) { const e = extraWeights(now); if (e) for (const [i, x] of e) w[i] += x; }
    return w;
  }

  /** The best next view for camera `c` (index or object) at `now`. */
  function choose(c, now) {
    const weights = computeWeights(now);
    let best = null;
    for (const v of c.views) {
      const mt = moveTime(c, c.at, v);
      let value = 0;
      for (const s of v.spaces) {
        const factor = claim[s.i] > now ? W.claimedFactor : 1;
        value += s.vis * weights[s.i] * factor;
      }
      const score = value / mt.total;
      if (!best || score > best.score) best = { view: v, score, value, mt };
    }
    return best;
  }

  function tourNext(c) {
    if (!c.views.length) return null;
    c.tourIdx = ((c.tourIdx ?? -1) + 1) % c.views.length;
    const v = c.views[c.tourIdx];
    return { view: v, score: 0, value: 0, mt: moveTime(c, c.at, v) };
  }

  /**
   * Every camera free at `now` picks its next view. Returns the new plans:
   * [{ cam, view, readyAt (picture taken), doneAt (result in the engine) }].
   */
  function tick(now) {
    const plans = [];
    for (const c of cams) {
      if (c.failed || c.busyUntil > now || c.tracking) continue; // tracking: held by the vehicle tracker
      // "periodic": the conventional PTZ tour, the camera's views in a fixed order
      // "mixed": alternate the tour (every space gets a regular look) with the most useful view right now
      const b = policy === "periodic" ? tourNext(c) : policy === "mixed" ? ((c.mixK = (c.mixK || 0) + 1) % 2 ? tourNext(c) : choose(c, now)) : choose(c, now);
      if (!b) continue;
      c.at = { pan: b.view.pan, tilt: b.view.tilt, zoom: b.view.zoom };
      c.busyUntil = now + b.mt.total;
      const plan = { cam: c, view: b.view, readyAt: now + b.mt.ready, doneAt: now + b.mt.total, value: b.value };
      c.plan = plan;
      for (const s of b.view.spaces) claim[s.i] = Math.max(claim[s.i], plan.doneAt);
      plans.push(plan);
    }
    return plans;
  }

  return {
    cams, tick, choose, computeWeights,
    coverage: () => coveredBy.filter((k) => k > 0).length / Math.max(1, n),
    blind: () => spaces.filter((_, i) => !coveredBy[i]).map((s) => s.id),
    setFailed: (id, failed = true) => { const c = cams.find((x) => x.id === id); if (c) c.failed = failed; },
  };
}
