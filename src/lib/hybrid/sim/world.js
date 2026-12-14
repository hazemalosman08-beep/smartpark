// The hybrid simulation: a lot, cars that arrive, look for a space (guided by
// SmartPark or not), park, sometimes move, and leave; and the sensors of one
// configuration feeding the REAL engine, scheduler and navigator
// (src/lib/hybrid/*). Truth is kept apart from what the engine believes, so
// every metric compares the engine with the truth.
//
// Configurations:
//   A fixed cameras        B entrance/exit cameras only   C PTZ only
//   D phones only          E entrance/exit + PTZ          F entrance/exit + PTZ + phones
import { createOccupancyEngine } from "../occupancyEngine.js";
import { createTagRegistry } from "../tags.js";
import { createPtzScheduler, carPixels } from "../ptzScheduler.js";
import { createVehicleTracker } from "../vehicleTracker.js";
import { similarity } from "../appearance.js";
import { spaceLikelihoods } from "../phoneParking.js";
import { createTrip } from "../navigator.js";
import { driveDist, makeLot, walkDist } from "./lotGen.js";
import { createVisibility, fixedResolves, makeAppearance, makeRand, observeFingerprint, WEATHER } from "./sensors.js";
import { placeCameras } from "./placement.js";

export const CONFIGS = {
  A: { label: "Fixed cameras", fixed: true },
  B: { label: "Entrance/exit cameras only", gates: true },
  C: { label: "PTZ cameras only", ptz: true },
  D: { label: "Smartphones only", phones: true },
  E: { label: "Entrance/exit + PTZ", gates: true, ptz: true },
  F: { label: "Entrance/exit + PTZ + smartphones", gates: true, ptz: true, phones: true },
  // event-driven active tracking (vehicleTracker.js) and the conventional baseline
  G: { label: "Entrance/exit + PTZ, active tracking (one car per camera)", gates: true, ptz: true, track: "lock" },
  H: { label: "Entrance/exit + PTZ, active tracking (several cars per camera)", gates: true, ptz: true, track: "multi" },
  P: { label: "PTZ periodic tour (conventional)", ptz: true, periodic: true },
};

// m(t): arrivals as a share of capacity per mean stay (steady fill = m).
export const SCENARIOS = {
  normal: { label: "Normal day", f0: 0.55, dwellMin: 120, m: () => 0.6 },
  peak: { label: "Peak demand", f0: 0.7, dwellMin: 180, m: (t) => (t < 4500 ? 1.25 : 0.97) },
  class: { label: "University class changes", f0: 0.6, dwellMin: 75, m: (t) => 0.45 + (t % 3600 >= 1200 && t % 3600 < 1800 ? 3.2 : 0), classWaves: true },
  mall: { label: "Shopping-mall rush", f0: 0.4, dwellMin: 70, m: (t) => 0.6 + 0.5 * Math.min(1, t / 5400) + (t > 5400 && t < 7200 ? 0.3 : 0) },
  // a fixed number of arrivals per minute (P.arrivalsPerMin), stays set so the lot settles ~85% full
  steady: { label: "Steady arrival rate (capacity test)", f0: 0.85, dwellMin: null, m: null, steady: true },
};

export const DEFAULT_PARAMS = {
  n: 500, config: "F", scenario: "peak", weather: "clear", seed: 1,
  durationSec: 3 * 3600, warmupSec: 1200, sampleEverySec: 30,
  adoption: 0.25, follow: 0.85, reid: "learned", reidNoise: 0.35, moveShare: 0.03, lookalikeShare: 0, treeShare: 0,
  gpsSigma: 5, phoneDetect: 0.9, phoneLeftDetect: 0.85, confirmShare: 0.35, btShare: 0.4,
  ptz: { count: null, policy: "mixed", height: 20, mounts: ["light", "roof", "new"], res: "4k", panSpeed: 100, maxZoom: 30, minCarPx: 30, hfov1: 60 },
  fixed: { count: null, height: 20, res: "4k", hfov1: 105, minCarPx: 20, periodSec: 5, target: 0.995 },
  failures: { ptzShare: 0, fixedShare: 0, at: 5400 },
  driveSpeed: 4, minArriveFree: 0.98,
  arrivalsPerMin: 5, // scenario "steady"
  lanes: false, // true: cars follow the aisles and drive lanes on screen (display; legs keep their times)
  parkLeg: false, // true: a cruising car drives the last metres into its space (needed to follow cars; off keeps earlier runs comparable)
  // active tracking: options for vehicleTracker.js plus the sensing model (assumptions, not measurements)
  track: { occlusionPerMin: 0.6, occlusionSec: [3, 15], swapPerSec: 0.03, posNoise: 0.4, acquireRadius: 40 },
};

const RES = { "4k": { w: 3840, h: 2160 }, "8k": { w: 7680, h: 4320 } };
const merge = (a, b) => { const o = { ...a }; for (const [k, v] of Object.entries(b || {})) o[k] = v && typeof v === "object" && !Array.isArray(v) && a[k] && typeof a[k] === "object" ? { ...a[k], ...v } : v; return o; };

function heap() {
  const a = [];
  return {
    push(e) { a.push(e); let i = a.length - 1; while (i) { const p = (i - 1) >> 1; if (a[p].at <= a[i].at) break; [a[p], a[i]] = [a[i], a[p]]; i = p; } },
    pop() { const top = a[0], last = a.pop(); if (a.length) { a[0] = last; let i = 0; for (;;) { const l = 2 * i + 1, r = l + 1; let m = i; if (l < a.length && a[l].at < a[m].at) m = l; if (r < a.length && a[r].at < a[m].at) m = r; if (m === i) break; [a[m], a[i]] = [a[i], a[m]]; i = m; } } return top; },
    peek: () => a[0], get size() { return a.length; },
  };
}

export function createWorld(input = {}) {
  const P = merge(DEFAULT_PARAMS, input);
  const C = CONFIGS[P.config];
  let S = SCENARIOS[P.scenario];
  if (S.steady) {
    const n0 = input.lot ? input.lot.spaces.length : P.n;
    const dwellMin = Math.max(10, (0.85 * n0) / P.arrivalsPerMin);
    S = { ...S, dwellMin, m: () => (P.arrivalsPerMin * dwellMin) / n0 };
  }
  const W = WEATHER[P.weather] || WEATHER.clear;
  const rand = makeRand(P.seed * 7919 + 13);
  const lot = input.lot || makeLot(P.n, { seed: P.seed });
  const sp = lot.spaces, N = sp.length;
  const idx = new Map(sp.map((s, i) => [s.id, i]));
  const vis = createVisibility(lot, makeRand(P.seed * 31 + 7), { treeShare: P.treeShare, weather: W });
  const tags = C.gates ? createTagRegistry({ rand: makeRand(P.seed + 99) }) : null;
  const engine = createOccupancyEngine({ spaces: sp, prior: S.f0, meanStaySec: S.dwellMin * 60, tags });

  // ---- truth ----
  const occ = new Array(N).fill(null); // car in space i
  const occOf = (i) => occ[i];
  const cars = new Map();
  let carSeq = 0;
  const q = heap();
  const at = (t, fn) => q.push({ at: t, fn });
  let now = 0;
  const log = []; // visible events for the dashboard
  const note = (e) => { log.push({ at: now, ...e }); if (log.length > 300) log.shift(); };

  // ---- metrics ----
  const M = {
    samples: 0, conf: { occ: { occ: 0, avail: 0, unknown: 0 }, free: { occ: 0, avail: 0, unknown: 0 } }, verifiedShare: 0,
    nav: { appArrivals: 0, guided: 0, guidedOk: 0, guidedTaken: 0, zone: 0, none: 0, reroutes: 0, ignored: 0, late: 0, lateOk: 0, lateTaken: 0 },
    search: { app: [], other: [] }, walk: { app: [], other: [] }, turnedAway: 0, arrivals: 0,
    latency: [], latencyMissed: 0,
    reid: { exits: 0, exitSeen: 0, sure: 0, sureRight: 0, sureWrong: 0, links: 0, linksRight: 0, linksWrong: 0, moves: 0, movesSeen: 0 },
    looks: 0, readings: 0,
    track: { confirms: 0, right: 0, wrong: 0, recovered: 0, swaps: 0, confirmDelay: [], arrivalsTagged: 0 },
    util: { track: 0, other: 0, verify: 0, idle: 0 },
  };
  const pending = new Map(); // space -> { at, occ }
  const markChange = (i, isOcc) => {
    if (now < P.warmupSec) return;
    if (pending.has(i)) M.latencyMissed += 1; // changed again before the engine caught up
    pending.set(i, { at: now, occ: isOcc });
  };
  const labelOf = (i) => {
    const st = engine.stateOf(sp[i].id, now);
    if (st === "assigned") return engine.pNow(sp[i].id, now) >= 0.5 ? "occ" : "avail";
    if (st.endsWith("available")) return "avail";
    if (st.endsWith("occupied")) return "occ";
    return "unknown";
  };

  // ---- cameras ----
  const ptzCams = [];
  let scheduler = null;
  if (C.ptz) {
    const res = RES[P.ptz.res] || RES["4k"];
    const count = P.ptz.count ?? Math.max(1, Math.ceil(N / 120));
    const placed = input.ptzCameras || placeCameras(lot, { kind: "ptz", count, height: P.ptz.height, mounts: P.ptz.mounts, res, maxZoom: P.ptz.maxZoom, minCarPx: P.ptz.minCarPx, hfov1: P.ptz.hfov1, costOf: P.ptz.costOf }).cameras;
    for (const c of placed) ptzCams.push({ ...c, res, panSpeed: P.ptz.panSpeed, tiltSpeed: P.ptz.panSpeed * 0.6, maxZoom: P.ptz.maxZoom, minCarPx: P.ptz.minCarPx, hfov1: P.ptz.hfov1 });
    scheduler = createPtzScheduler({ cameras: ptzCams, spaces: sp, engine, visibility: (cam, s) => vis.expected(cam, idx.get(s.id)), policy: C.periodic ? "periodic" : P.ptz.policy || "priority", weights: P.ptz.weights || {}, extraWeights: C.track ? (t) => tracker?.extraWeights(t) : null });
  }
  const fixedCams = [];
  if (C.fixed) {
    const res = RES[P.fixed.res] || RES["4k"];
    const placed = input.fixedCameras || placeCameras(lot, { kind: "fixed", count: P.fixed.count ?? 400, height: P.fixed.height, mounts: P.fixed.mounts || ["new"], res, hfov1: P.fixed.hfov1, minCarPx: P.fixed.minCarPx, target: P.fixed.target }).cameras;
    for (const c of placed) {
      const cam = { ...c, res, hfov1: c.hfov1 || P.fixed.hfov1 };
      cam.list = [];
      sp.forEach((s, i) => { if (fixedResolves(cam, s, P.fixed.minCarPx) && vis.expected(cam, i) > 0) cam.list.push(i); });
      cam.last = new Map();
      fixedCams.push(cam);
    }
  }
  // ---- active tracking ----
  let tracker = null;
  const followCar = new WeakMap(); // task -> the car it is really following (truth)
  const tagCar = new Map(); // tag -> its car (truth)
  const TR = P.track;
  if (C.track && scheduler && tags) {
    const { occlusionPerMin, occlusionSec, swapPerSec, posNoise, acquireRadius, ...opts } = TR;
    tracker = createVehicleTracker({ cams: scheduler.cams, spaces: sp, engine, visibility: (cam, s) => vis.expected(cam, idx.get(s.id)), rand, options: { mode: C.track, countFrom: P.warmupSec, ...opts } });
  }
  // nearest space to a point (grid of 10 m cells)
  const cellOf = (x, y) => `${Math.floor(x / 10)},${Math.floor(y / 10)}`;
  const gridIdx = new Map();
  sp.forEach((q, j) => { const k = cellOf(q.x, q.y); if (!gridIdx.has(k)) gridIdx.set(k, []); gridIdx.get(k).push(j); });
  function nearestIdx(p) {
    let ni = -1, nd = Infinity;
    for (let r = 0; r <= 2 && ni < 0; r += 1) for (let gx = -r; gx <= r; gx += 1) for (let gy = -r; gy <= r; gy += 1) {
      for (const j of gridIdx.get(`${Math.floor(p.x / 10) + gx},${Math.floor(p.y / 10) + gy}`) || []) { const q = Math.abs(sp[j].x - p.x) + Math.abs(sp[j].y - p.y); if (q < nd) { nd = q; ni = j; } }
    }
    return ni;
  }
  const carAt = (car) => (car.state === "parked" ? car.pos : posOf(car));
  function sense(cam, task) {
    const car = followCar.get(task) || tagCar.get(task.tagId);
    if (!car || car.state === "gone") return { seen: false };
    const p = carAt(car);
    if (!p) return { seen: false };
    const near = Math.hypot(p.x - task.pos.x, p.y - task.pos.y);
    if (near > (task.state === "pending" ? TR.acquireRadius : 30)) return { seen: false };
    const d = Math.hypot(p.x - cam.x, p.y - cam.y);
    if (carPixels(cam, d, cam.maxZoom) < tracker.options.trackMinPx) return { seen: false };
    // occlusion episodes (rows of tall cars, trees, buildings): more where the camera sees the area badly
    const ni = nearestIdx(p);
    const av = ni >= 0 ? vis.expected(cam, ni) : 0.6;
    const key = `${cam.id}`;
    car.occ = car.occ || {};
    if ((car.occ[key] || 0) > now) return { seen: false };
    if (rand() < (TR.occlusionPerMin / 60) * (1.2 - av)) { car.occ[key] = now + TR.occlusionSec[0] + rand() * (TR.occlusionSec[1] - TR.occlusionSec[0]); return { seen: false }; }
    if (rand() > W.vis * (0.75 + 0.25 * av)) return { seen: false };
    return { seen: true, pos: { x: p.x + rand.normal() * TR.posNoise, y: p.y + rand.normal() * TR.posNoise } };
  }
  // two followed cars passing close in one camera's picture can be swapped (look-alikes more often)
  const still = Object.assign(() => 0.5, { normal: () => 0 });
  const trueFp = (app) => (app.fp ||= observeFingerprint(app, still, WEATHER.clear, P));
  function maybeSwap() {
    for (const c of scheduler.cams) {
      const ids = [...(tracker.camState(c.id)?.tasks || [])];
      if (ids.length < 2) continue;
      for (let a = 0; a < ids.length; a += 1) for (let b = a + 1; b < ids.length; b += 1) {
        const ta = tracker.tasks.get(ids[a]), tb = tracker.tasks.get(ids[b]);
        const ca = ta && followCar.get(ta), cb = tb && followCar.get(tb);
        if (!ca || !cb) continue;
        const pa = carAt(ca), pb = carAt(cb);
        if (!pa || !pb || Math.hypot(pa.x - pb.x, pa.y - pb.y) > 5) continue;
        const look = similarity(trueFp(ca.app), trueFp(cb.app));
        if (rand() < TR.swapPerSec * look) { followCar.set(ta, cb); followCar.set(tb, ca); if (now >= P.warmupSec) M.track.swaps += 1; }
      }
    }
  }
  function trackTick() {
    maybeSwap();
    for (const a of tracker.step(now, sense)) {
      const cam = a.cam;
      if (a.type === "confirm") {
        const i = a.spaceIndex, task = a.task;
        at(a.readyAt, () => {
          const seen = vis.read(cam, i, occOf);
          at(a.doneAt, () => {
            if (seen) reading(i, seen, "ptz", cam);
            const there = occ[i];
            const fp = seen === "car" && there ? observeFingerprint(there.app, rand, W, P) : null;
            const r = tracker.confirmResult(task, i, fp, now, { readable: seen != null });
            if (task.since >= P.warmupSec && r?.ok) {
              M.track.confirms += 1;
              if (there && there.tag === r.tagId) { M.track.right += 1; if (there.parkedAt != null) M.track.confirmDelay.push(now - there.parkedAt); }
              else M.track.wrong += 1;
              if (r.recovered) M.track.recovered += 1;
            }
          });
        });
      } else if (a.type === "search") {
        const task = a.task;
        at(a.readyAt, () => {
          const shot = a.view.spaces.map((s) => [s.i, vis.read(cam, s.i, occOf)]);
          const car = followCar.get(task) || tagCar.get(task.tagId);
          let spotted = null;
          if (car && car.state !== "parked" && car.state !== "gone") {
            const p = carAt(car);
            if (p) {
              const b = (Math.atan2(p.y - cam.y, p.x - cam.x) * 180) / Math.PI;
              if (Math.abs(((b - a.view.pan + 540) % 360) - 180) <= a.view.hf / 2 && rand() < W.vis * 0.8) spotted = p;
            }
          }
          at(a.doneAt, () => {
            for (const [i, seen] of shot) if (seen) reading(i, seen, "ptz", cam, true);
            if (spotted) tracker.found(task, spotted, now, cam);
          });
        });
      }
    }
  }

  if (P.failures.ptzShare || P.failures.fixedShare) {
    at(P.failures.at, () => {
      const kill = (list, share, fn) => { const k = Math.round(list.length * share); for (let j = 0; j < k; j += 1) fn(list[Math.floor((j * list.length) / Math.max(1, k))]); };
      kill(ptzCams, P.failures.ptzShare, (c) => { scheduler.setFailed(c.id); note({ type: "camera-failed", cam: c.id }); });
      kill(fixedCams, P.failures.fixedShare, (c) => { c.failed = true; note({ type: "camera-failed", cam: c.id }); });
    });
  }

  // ---- readings ----
  function reading(i, seen, source, cam, forceFp = false) {
    // seen: "car" | "free" (what is physically there and visible)
    let isOcc = seen === "car";
    if (rand() > W.detect) isOcc = !isOcc; // detector error
    const car = occ[i];
    const fingerprint = isOcc && car && tags && (forceFp || engine.needsFingerprint(sp[i].id, now)) ? observeFingerprint(car.app, rand, W, P) : null;
    M.readings += 1;
    const before = tags && car ? car.tag : null;
    engine.cameraReading({ spaceId: sp[i].id, occupied: isOcc, at: now, source, conf: 0.95, fingerprint });
    if (tags && isOcc && car) {
      // association quality: is the car seen here attached to its own tag?
      const linked = engine.raw(sp[i].id).tagId;
      if (linked) { M.reid.links += 1; if (linked === before) M.reid.linksRight += 1; else M.reid.linksWrong += 1; }
      if (car.moved && linked && linked === before && !car.moveSeen) { car.moveSeen = true; if (now >= P.warmupSec) M.reid.movesSeen += 1; }
    }
    if (cam) cam.lastSeen = now;
  }
  function ptzTick() {
    for (const plan of scheduler.tick(now)) {
      M.looks += 1;
      const cam = plan.cam;
      at(plan.readyAt, () => {
        const shot = plan.view.spaces.map((s) => [s.i, vis.read(cam, s.i, occOf)]);
        at(plan.doneAt, () => { for (const [i, seen] of shot) if (seen) reading(i, seen, "ptz", cam); });
      });
    }
  }
  function fixedTick(k) {
    for (let c = k % 2; c < fixedCams.length; c += 2) {
      const cam = fixedCams[c];
      if (cam.failed) continue;
      for (const i of cam.list) { const seen = vis.read(cam, i, occOf); if (seen) reading(i, seen, "fixed", cam); }
    }
  }

  // ---- cars ----
  const zoneOrder = new Map(); // destination -> zones by walking distance
  const zonesFor = (dest) => {
    if (!zoneOrder.has(dest.id)) zoneOrder.set(dest.id, lot.zones.slice().sort((a, b) => Math.hypot(a.x - dest.x, a.y - dest.y) - Math.hypot(b.x - dest.x, b.y - dest.y)));
    return zoneOrder.get(dest.id);
  };
  // lanes: out to the space's aisle, along it to the nearest drive lane, along the lane, into the other aisle
  const laneXs = Array.from({ length: (lot.sectionsAcross || 1) + 1 }, (_, c) => 4.5 + c * ((lot.perRow || 0) * 2.7 + 9));
  const aisleY = (p) => {
    const j = nearestIdx(p);
    if (j < 0 || Math.abs(sp[j].x - p.x) + Math.abs(sp[j].y - p.y) > 0.6) return p.y;
    return sp[j].y + (sp[j].side ? 1 : -1) * (5.5 / 2 + 3.5);
  };
  function lanePath(a, b) {
    const ya = aisleY(a), yb = aisleY(b);
    if (Math.abs(ya - yb) < 0.5) return [a, { x: a.x, y: ya }, { x: b.x, y: ya }, b];
    const mid = (a.x + b.x) / 2, L = laneXs.reduce((u, v) => (Math.abs(v - mid) < Math.abs(u - mid) ? v : u));
    return [a, { x: a.x, y: ya }, { x: L, y: ya }, { x: L, y: yb }, { x: b.x, y: yb }, b];
  }
  const legTo = (car, from, to, t1) => { car.leg = { from, to, t0: now, t1, path: P.lanes ? lanePath(from, to) : null }; };
  const posOf = (car) => {
    if (!car.leg) return car.pos || null;
    const { from, to, t0, t1, path } = car.leg;
    const f = Math.min(1, Math.max(0, (now - t0) / Math.max(1, t1 - t0)));
    if (path) {
      const seg = []; let tot = 0;
      for (let k = 1; k < path.length; k += 1) { const d = Math.abs(path[k].x - path[k - 1].x) + Math.abs(path[k].y - path[k - 1].y); seg.push(d); tot += d; }
      let left = f * tot;
      for (let k = 1; k < path.length; k += 1) {
        if (left <= seg[k - 1] || k === path.length - 1) { const u = seg[k - 1] ? Math.min(1, left / seg[k - 1]) : 1; return { x: path[k - 1].x + (path[k].x - path[k - 1].x) * u, y: path[k - 1].y + (path[k].y - path[k - 1].y) * u }; }
        left -= seg[k - 1];
      }
    }
    // along x first, then y
    const dx = Math.abs(to.x - from.x), dy = Math.abs(to.y - from.y), d = f * (dx + dy);
    return d <= dx ? { x: from.x + Math.sign(to.x - from.x) * d, y: from.y } : { x: to.x, y: from.y + Math.sign(to.y - from.y) * (d - dx) };
  };

  function newCar(t0, { initial = false } = {}) {
    const id = `car${(carSeq += 1)}`;
    const app = makeAppearance(rand, { lookalikeShare: P.lookalikeShare });
    const gate = lot.gates[Math.floor(rand() * lot.gates.length)];
    const dest = lot.dests[Math.floor(rand() * lot.dests.length)];
    const isApp = rand() < P.adoption;
    const car = { id, app, gate, dest, isApp, phone: isApp && C.phones, t0, state: "new", tag: null, space: -1, bt: rand() < P.btShare };
    cars.set(id, car);
    if (tags && (initial || rand() < W.gate)) {
      const fp = observeFingerprint(app, rand, W, P);
      car.tag = initial ? tags.enter({ at: t0, fingerprint: fp }).id : engine.gateEntry({ at: now, fingerprint: fp, gateId: gate.id }).id;
      tagCar.set(car.tag, car);
      if (tracker && !initial) {
        const task = tracker.arrival({ tagId: car.tag, at: now, pos: { x: gate.x, y: gate.y } });
        if (task) followCar.set(task, car);
        if (now >= P.warmupSec) M.track.arrivalsTagged += 1;
      }
      if (!initial) note({ type: "entry", car: id, tag: car.tag, gate: gate.id });
    } else if (!initial) note({ type: "entry", car: id, tag: null, gate: gate.id, missed: Boolean(tags) });
    return car;
  }
  function dwell() {
    const m = S.dwellMin * 60, sd = 0.5;
    return Math.max(300, Math.exp(Math.log(m) - sd * sd / 2 + sd * rand.normal()));
  }
  function park(car, i) {
    car.state = "parked"; car.space = i; car.leg = null; car.pos = { x: sp[i].x, y: sp[i].y };
    occ[i] = car; markChange(i, true);
    car.parkedAt = now;
    if (car.trip) { car.trip.done(now); car.trip = null; }
    if (!car.searchDone) {
      car.searchDone = true;
      if (now >= P.warmupSec) {
        (car.isApp ? M.search.app : M.search.other).push(now - car.t0);
        (car.isApp ? M.walk.app : M.walk.other).push(walkDist(sp[i], car.dest) / 1.3);
      }
    }
    if (!car.leaveAt) {
      let stay = dwell();
      if (S.classWaves && rand() < 0.7) stay = 3000 + rand() * 600 - (now % 3600 - 1200 > 0 ? 0 : 0);
      car.leaveAt = now + stay;
      at(car.leaveAt, () => leave(car));
      if (rand() < P.moveShare) { car.willMove = true; at(now + 600 + rand() * 1200, () => moveCar(car)); }
    }
    if (car.phone) phoneParked(car, i);
    note({ type: "parked", car: car.id, space: sp[i].id, tag: car.tag });
  }
  function phoneParked(car, i) {
    if (rand() > P.phoneDetect * (car.bt ? 1 : 0.95)) { car.phoneSpaces = null; return; }
    const delay = 20 + rand() * 70;
    at(now + delay, () => {
      if (car.space !== i) return;
      const sig = P.gpsSigma;
      const loc = { x: sp[i].x + rand.normal() * sig, y: sp[i].y + rand.normal() * sig };
      const heading = (sp[i].angle * 180) / Math.PI + rand.normal() * 20 + (rand() < 0.5 ? 180 : 0);
      const near = [];
      const reach = 3 * Math.max(3, sig) + 3;
      for (let j = 0; j < N; j += 1) if (Math.abs(sp[j].x - loc.x) < reach && Math.abs(sp[j].y - loc.y) < reach) near.push(sp[j]);
      const cands = spaceLikelihoods(near, { at: loc, acc: sig * (0.7 + 0.6 * rand()), heading }, (id) => engine.pNow(id, now));
      engine.observeSomewhere({ candidates: cands, at: now, source: "phone" });
      car.phoneSpaces = cands;
      if (rand() < (car.guided ? P.confirmShare : P.confirmShare * 0.4)) {
        const tap = rand() < 0.97 ? i : Math.max(0, Math.min(N - 1, i + (rand() < 0.5 ? -1 : 1)));
        engine.observe({ spaceId: sp[tap].id, occupied: true, at: now, source: "driver" });
        car.phoneSpaces = [{ spaceId: sp[tap].id, prob: 0.97 }];
      }
    });
  }
  function phoneLeft(car) {
    if (!car.phone || !car.phoneSpaces || rand() > P.phoneLeftDetect) return;
    const spaces = car.phoneSpaces;
    at(now + 10 + rand() * 30, () => { for (const c of spaces) engine.observeLeft({ spaceId: c.spaceId, at: now, source: "phone-left", conf: 0.85 * c.prob }); });
  }
  function unpark(car) {
    const i = car.space;
    if (i >= 0 && occ[i] === car) { occ[i] = null; markChange(i, false); }
    car.space = -1; car.pos = { x: sp[i].x, y: sp[i].y };
    phoneLeft(car);
    return i;
  }
  function leave(car) {
    if (car.state !== "parked") return;
    unpark(car);
    car.state = "leaving";
    const gate = lot.gates.reduce((a, g) => (Math.hypot(g.x - car.pos.x, g.y - car.pos.y) < Math.hypot(a.x - car.pos.x, a.y - car.pos.y) ? g : a));
    const t1 = now + 20 + (Math.abs(gate.x - car.pos.x) + Math.abs(gate.y - car.pos.y)) / P.driveSpeed;
    legTo(car, car.pos, gate, t1);
    at(t1, () => exitGate(car));
  }
  // Every car leaves through an exit gate, parked or not (a gate camera counts it).
  function exitGate(car, { parked = true } = {}) {
    car.state = "gone"; cars.delete(car.id);
    if (car.tag) tagCar.delete(car.tag);
    if (parked && now >= P.warmupSec) M.reid.exits += 1;
    if (!tags || rand() > W.gate) return;
    const r = engine.gateExit({ at: now, fingerprint: observeFingerprint(car.app, rand, W, P) });
    if (parked && now >= P.warmupSec) {
      M.reid.exitSeen += 1;
      if (r.sure) { M.reid.sure += 1; if (r.tag.id === car.tag) M.reid.sureRight += 1; else M.reid.sureWrong += 1; }
    }
    note({ type: "exit", car: car.id, sure: r.sure, right: r.sure ? r.tag.id === car.tag : null });
  }
  function moveCar(car) {
    if (car.state !== "parked") return;
    const from = car.space;
    const z = sp[from].zone;
    let best = -1, bd = Infinity;
    for (let j = 0; j < N; j += 1) {
      if (occ[j] || j === from) continue;
      const d = Math.abs(sp[j].x - sp[from].x) + Math.abs(sp[j].y - sp[from].y) + (sp[j].zone === z ? 0 : 20);
      if (d < bd && d < 80) { bd = d; best = j; }
    }
    if (best < 0) return;
    unpark(car);
    car.state = "moving"; car.moved = true; car.moveSeen = false;
    if (now >= P.warmupSec) M.reid.moves += 1;
    const t1 = now + 30 + bd / P.driveSpeed;
    legTo(car, car.pos, sp[best], t1);
    note({ type: "moving", car: car.id, from: sp[from].id });
    at(t1, () => { if (occ[best]) { cruise(car, zonesFor(car.dest)); return; } park(car, best); });
  }

  // Driving to a guided space, or cruising zone by zone.
  function cruise(car, order, k = 0, from = car.pos || car.gate) {
    car.state = "cruising"; car.mode = car.mode || "cruise";
    if (k >= order.length || now - car.t0 > 1800) { if (now >= P.warmupSec) M.turnedAway += 1; note({ type: "turned-away", car: car.id }); exitGate(car, { parked: false }); return; }
    const z0 = order[k];
    // parkLeg: drive along the row's aisle (its centre is in the middle of the spaces)
    const z = P.parkLeg ? { ...z0, y: z0.y + (z0.spaces[0]?.side ? 1 : -1) * (5.5 / 2 + 3.5) } : z0;
    const t1 = now + 8 + (Math.abs(z.x - from.x) + Math.abs(z.y - from.y)) / P.driveSpeed;
    legTo(car, from, { x: z.x, y: z.y }, t1);
    at(t1, () => {
      car.pos = { x: z.x, y: z.y };
      // SmartPark drivers given a zone: once there, the app may now name a
      // space (the drive left is short, so it is less likely to be taken).
      if (car.isApp && car.trip && car.mode !== "guided" && car.state === "cruising") {
        const r = car.trip.start(now);
        if (r.kind === "space") { car.late = true; if (now >= P.warmupSec) { M.nav.late += 1; car.lateCounted = true; } follow(car, r, false); return; }
      }
      let best = -1, bd = Infinity;
      for (const s of z.spaces) {
        const i = idx.get(s.id);
        if (occ[i] || rand() > 0.92) continue; // a free space can be missed while driving by
        const d = walkDist(s, car.dest);
        if (d < bd) { bd = d; best = i; }
      }
      if (best >= 0 && P.parkLeg) {
        const t2 = now + 4 + (Math.abs(sp[best].x - z.x) + Math.abs(sp[best].y - z.y)) / P.driveSpeed;
        legTo(car, { x: z.x, y: z.y }, sp[best], t2);
        at(t2, () => { if (car.state !== "cruising") return; if (occ[best]) { car.pos = { x: sp[best].x, y: sp[best].y }; cruise(car, order, k + 1, car.pos); } else park(car, best); });
      } else if (best >= 0) park(car, best);
      else cruise(car, order, k + 1, z);
    });
  }
  function startGuided(car) {
    const gate = car.gate;
    car.trip = createTrip(engine, sp, {
      by: car.id, from: gate, destination: car.dest, appShare: P.adoption, driveSpeed: P.driveSpeed, minArriveFree: P.minArriveFree,
      driveDist: (s) => driveDist(lot, car.pos || gate, s), walkDist: (s) => walkDist(s, car.dest),
    });
    const r = car.trip.start(now);
    const count = now >= P.warmupSec;
    if (count) M.nav.appArrivals += 1;
    if (rand() > P.follow) { if (count) M.nav.ignored += 1; car.trip = null; cruise(car, zonesFor(car.dest)); return; }
    follow(car, r, true);
  }
  function follow(car, r, first) {
    const count = now >= P.warmupSec;
    if (r.kind === "space") {
      const i = idx.get(r.space.id);
      if (first && count) { M.nav.guided += 1; car.guidedCounted = true; }
      car.guided = true; car.mode = "guided"; car.target = i; car.state = "driving";
      if (first) car.firstTarget = i;
      const from = car.pos || car.gate;
      const t1 = now + driveDist(lot, from, sp[i]) / P.driveSpeed;
      legTo(car, from, sp[i], t1);
      car.arrive = t1;
      note({ type: "guided", car: car.id, space: sp[i].id, p: +r.pArrive.toFixed(3) });
      at(t1, () => arriveAt(car, i));
    } else {
      if (first && count) { if (r.kind === "zone") M.nav.zone += 1; else M.nav.none += 1; }
      car.mode = r.kind;
      const order = zonesFor(car.dest);
      if (r.kind === "zone") {
        const z = lot.zones.find((x) => x.id === r.zone);
        note({ type: "zone-guidance", car: car.id, zone: r.zone });
        cruise(car, [z, ...order.filter((x) => x !== z)]);
      } else cruise(car, order);
    }
  }
  function arriveAt(car, i) {
    if (car.state !== "driving" || car.target !== i) return;
    car.pos = { x: sp[i].x, y: sp[i].y };
    const first = car.firstTarget === i && !car.firstDone;
    if (first) car.firstDone = true;
    const late = car.late && !car.lateDone && car.lateCounted;
    if (late) car.lateDone = true;
    if (late && now >= P.warmupSec) { if (!occ[i]) M.nav.lateOk += 1; else M.nav.lateTaken += 1; }
    if (!occ[i]) {
      if (first && car.guidedCounted) M.nav.guidedOk += 1;
      park(car, i);
      return;
    }
    if (first && car.guidedCounted) M.nav.guidedTaken += 1;
    note({ type: "space-taken-on-arrival", car: car.id, space: sp[i].id });
    if (rand() < 0.5) engine.observe({ spaceId: sp[i].id, occupied: true, at: now, source: "driver" });
    if (!car.trip) { cruise(car, zonesFor(car.dest)); return; }
    car.reroutes = (car.reroutes || 0) + 1;
    if (now >= P.warmupSec) M.nav.reroutes += 1;
    car.trip.done(now);
    const r = car.trip.start(now); // `tried` excludes this one
    if (car.reroutes > 4) { car.trip = null; cruise(car, zonesFor(car.dest)); return; }
    follow(car, r, false);
  }
  // While driving to a space: if it is seen taken, reroute at once.
  function monitorTrips() {
    for (const car of cars.values()) {
      if (car.state !== "driving" || !car.trip) continue;
      const r = car.trip.step(now);
      if (r.rerouted) {
        if (now >= P.warmupSec) M.nav.reroutes += 1;
        car.pos = posOf(car); car.leg = null;
        note({ type: "reroute", car: car.id });
        follow(car, r, false);
      }
    }
  }
  function arrive() {
    const car = newCar(now);
    if (now >= P.warmupSec) M.arrivals += 1;
    car.pos = { x: car.gate.x, y: car.gate.y };
    if (car.isApp) startGuided(car); else cruise(car, zonesFor(car.dest));
  }

  // ---- start: the lot as it is when the system starts ----
  {
    const order = sp.map((_, i) => i).sort(() => rand() - 0.5);
    const k = Math.round(N * S.f0);
    for (let j = 0; j < k; j += 1) {
      const i = order[j];
      const car = newCar(-rand() * S.dwellMin * 60, { initial: true });
      car.searchDone = true;
      occ[i] = car; car.state = "parked"; car.space = i; car.pos = { x: sp[i].x, y: sp[i].y };
      // steady: remaining stay of a car found parked = uniform share of a length-biased stay (stationary start)
      car.leaveAt = S.steady ? rand() * Math.exp(Math.log(S.dwellMin * 60) + 0.125 + 0.5 * rand.normal()) : rand() * S.dwellMin * 60 * 1.6;
      if (S.classWaves && rand() < 0.6) car.leaveAt = 1200 + rand() * 300 + (rand() < 0.5 ? 3600 : 0);
      at(car.leaveAt, () => leave(car));
      if (car.phone) car.phoneSpaces = [{ spaceId: sp[i].id, prob: 0.6 }];
    }
    if (tags) engine.setInside(k);
  }

  function poisson(lam) { if (lam > 30) return Math.max(0, Math.round(lam + Math.sqrt(lam) * rand.normal())); let L = Math.exp(-lam), k = 0, p = 1; do { k += 1; p *= rand(); } while (p > L); return k - 1; }

  function sample() {
    M.samples += 1;
    let verifiedN = 0;
    for (let i = 0; i < N; i += 1) {
      const l = labelOf(i);
      M.conf[occ[i] ? "occ" : "free"][l] += 1;
      const st = engine.stateOf(sp[i].id, now);
      if (st.startsWith("verified")) verifiedN += 1;
    }
    M.verifiedShare += verifiedN / N;
  }
  function checkLatency() {
    for (const [i, e] of pending) {
      if (Boolean(occ[i]) !== e.occ) { pending.delete(i); continue; }
      const l = labelOf(i);
      if ((e.occ && l === "occ") || (!e.occ && l === "avail")) { M.latency.push(now - e.at); pending.delete(i); }
    }
  }

  function step(dt = 1) {
    const end = now + dt;
    while (now < end) {
      now += 1;
      while (q.size && q.peek().at <= now) q.pop().fn();
      const lam = (S.m(now) * N) / (S.dwellMin * 60);
      for (let k = poisson(lam); k > 0; k -= 1) arrive();
      if (tracker) trackTick();
      if (scheduler) ptzTick();
      if (scheduler && now >= P.warmupSec) for (const c of scheduler.cams) {
        if (c.failed) continue;
        if (c.tracking) { if (tracker.camState(c.id).tasks.size) M.util.track += 1; else M.util.other += 1; }
        else if (c.busyUntil > now) M.util.verify += 1; else M.util.idle += 1;
      }
      if (fixedCams.length && now % Math.max(1, Math.round(P.fixed.periodSec / 2)) === 0) fixedTick(now / Math.round(P.fixed.periodSec / 2));
      if (now % 5 === 0) monitorTrips();
      if (tags && now % 30 === 0) { engine.reconcile(now); tags.purge(now); }
      if (now % 10 === 0 && now >= P.warmupSec) checkLatency();
      if (now >= P.warmupSec && now % P.sampleEverySec === 0) sample();
    }
    return now;
  }

  function run() { while (now < P.durationSec) step(Math.min(600, P.durationSec - now)); return results(); }

  function results() {
    const c = M.conf, occN = c.occ.occ + c.occ.avail + c.occ.unknown, freeN = c.free.occ + c.free.avail + c.free.unknown;
    const all = occN + freeN;
    const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : null);
    const pct = (a, p) => { if (!a.length) return null; const s = a.slice().sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
    const labeledAvail = c.occ.avail + c.free.avail;
    const nav = M.nav;
    return {
      params: { n: N, config: P.config, scenario: P.scenario, weather: P.weather, adoption: P.adoption, seed: P.seed },
      cameras: { ptz: ptzCams.length, fixed: fixedCams.length, ptzPoles: new Set(ptzCams.filter((x) => x.newPole).map((x) => `${x.x},${x.y}`)).size, fixedPoles: new Set(fixedCams.map((x) => `${x.x},${x.y}`)).size, ptzMounts: countBy(ptzCams, "mount"), gates: C.gates ? lot.gates.length : 0 },
      occupancy: {
        accuracy: (c.occ.occ + c.free.avail) / all, // unknown counts as wrong
        occupiedCorrect: c.occ.occ / occN, availableCorrect: freeN ? c.free.avail / freeN : null,
        unknownShare: (c.occ.unknown + c.free.unknown) / all,
        unknownWhenOccupied: c.occ.unknown / occN, unknownWhenFree: freeN ? c.free.unknown / freeN : null,
        falseAvailable: labeledAvail ? c.occ.avail / labeledAvail : 0, // of spaces shown available, share taken
        falseOccupied: freeN ? c.free.occ / freeN : null,
        knownAccuracy: (c.occ.occ + c.free.avail) / Math.max(1, all - c.occ.unknown - c.free.unknown),
        verifiedShare: M.samples ? M.verifiedShare / M.samples : 0,
        meanFill: occN / all,
      },
      navigation: {
        appDrivers: nav.appArrivals, guidedShare: nav.appArrivals ? nav.guided / nav.appArrivals : 0,
        availableOnArrival: nav.guided ? nav.guidedOk / nav.guided : null, // first recommended space still free
        lateGuidedShare: nav.appArrivals ? nav.late / nav.appArrivals : 0, // named a space once in the zone
        lateAvailableOnArrival: nav.lateOk + nav.lateTaken ? nav.lateOk / (nav.lateOk + nav.lateTaken) : null,
        anySpaceAvailableOnArrival: nav.guided + nav.lateOk + nav.lateTaken ? (nav.guidedOk + nav.lateOk) / (nav.guided + nav.lateOk + nav.lateTaken) : null,
        directedToOccupied: nav.appArrivals ? (nav.guidedTaken + nav.lateTaken) / nav.appArrivals : 0,
        zoneGuidance: nav.appArrivals ? nav.zone / nav.appArrivals : 0, noGuidance: nav.appArrivals ? nav.none / nav.appArrivals : 0,
        ignored: nav.appArrivals ? nav.ignored / nav.appArrivals : 0, reroutes: nav.reroutes,
        searchApp: mean(M.search.app), searchOther: mean(M.search.other), searchAppP90: pct(M.search.app, 0.9), searchOtherP90: pct(M.search.other, 0.9),
        walkApp: mean(M.walk.app), walkOther: mean(M.walk.other),
        turnedAway: M.arrivals ? M.turnedAway / M.arrivals : 0,
      },
      latency: { mean: mean(M.latency), p50: pct(M.latency, 0.5), p95: pct(M.latency, 0.95), under5s: M.latency.length ? M.latency.filter((x) => x <= 5).length / (M.latency.length + M.latencyMissed + pending.size) : null, detected: M.latency.length / Math.max(1, M.latency.length + M.latencyMissed + pending.size) },
      reid: tags ? {
        exitsSeen: M.reid.exits ? M.reid.exitSeen / M.reid.exits : null, sureShare: M.reid.exitSeen ? M.reid.sure / M.reid.exitSeen : null,
        sureCorrect: M.reid.sure ? M.reid.sureRight / M.reid.sure : null, wrongRelease: M.reid.exitSeen ? M.reid.sureWrong / M.reid.exitSeen : null,
        linkCorrect: M.reid.links ? M.reid.linksRight / M.reid.links : null, movesSeen: M.reid.moves ? M.reid.movesSeen / M.reid.moves : null,
      } : null,
      tracking: tracker ? (() => {
        const st = tracker.stats, T = M.track, u = M.util, camT = u.track + u.other + u.verify + u.idle;
        return {
          arrivalsTagged: T.arrivalsTagged, tasks: st.tasks,
          completion: T.arrivalsTagged ? T.right / T.arrivalsTagged : null, // followed in and confirmed in the right space
          confirmedAny: st.tasks ? st.confirmed / st.tasks : null,
          confirmCorrect: T.confirms ? T.right / T.confirms : null,
          confirmDelayMean: mean(T.confirmDelay), confirmDelayP90: pct(T.confirmDelay, 0.9),
          lostShare: T.arrivalsTagged ? st.lostGate / T.arrivalsTagged : null, lostReasons: st.lostReasons,
          reacquired: st.lostGate ? st.reacquired / st.lostGate : null, relocated: st.relocated, gaveUp: st.gaveUp, handoffs: st.handoffs, handoffFails: st.handoffFails,
          swaps: T.swaps, idRecovered: T.recovered, lowIdConfirms: st.lowIdConfirms,
          maxPending: st.maxPending, maxActive: st.maxActive, maxLost: st.maxLost,
          pendingWaitMean: mean(st.pendingWait),
          openAtEnd: tracker.tasks.size,
        };
      })() : null,
      utilization: scheduler ? (() => { const u = M.util, T = u.track + u.other + u.verify + u.idle || 1; return { tracking: u.track / T, searchConfirm: u.other / T, verifying: u.verify / T, idle: u.idle / T }; })() : null,
      cameraWork: { looksPerCamPerMin: ptzCams.length ? M.looks / ptzCams.length / (P.durationSec / 60) : null, readings: M.readings },
    };
  }
  const countBy = (list, k) => list.reduce((a, x) => { a[x[k]] = (a[x[k]] || 0) + 1; return a; }, {});

  function snapshot() {
    const spaces = new Array(N);
    for (let i = 0; i < N; i += 1) {
      const id = sp[i].id;
      spaces[i] = { occ: Boolean(occ[i]), bin: occ[i]?.app.bin ?? null, state: engine.stateOf(id, now), p: engine.pNow(id, now), tag: engine.raw(id).tagId };
    }
    const moving = [];
    for (const car of cars.values()) if (car.state !== "parked") { const p = posOf(car); if (p) moving.push({ id: car.id, tag: car.tag, bin: car.app.bin, x: p.x, y: p.y, mode: car.mode, isApp: car.isApp, target: car.target != null && car.state === "driving" ? sp[car.target] : null, leaving: car.state === "leaving" }); }
    const cams = ptzCams.map((c) => ({ id: c.id, x: c.x, y: c.y, h: c.h, failed: Boolean(c.failed || scheduler?.cams.find((k) => k.id === c.id)?.failed), plan: (() => { const k = scheduler.cams.find((x) => x.id === c.id); return k?.plan && k.plan.doneAt >= now - 1 ? { pan: k.plan.view.pan, zoom: k.plan.view.zoom, hf: k.plan.view.hf, spaces: k.plan.view.spaces.map((s) => s.i), value: k.plan.value } : null; })() }));
    const weights = scheduler ? Array.from(scheduler.computeWeights(now)) : null;
    const tracks = tracker ? tracker.list().map((t) => ({ tag: t.tagId, state: t.state, cam: t.cam?.id || null, x: t.pos.x, y: t.pos.y, likely: t.state === "lost" ? tracker.predict(t, now).slice(0, 6).map((o) => o.i) : null })) : null;
    return { t: now, tracks, trackLog: tracker ? tracker.log.slice(-30) : [], spaces, moving, cams, fixed: fixedCams.map((c) => ({ id: c.id, x: c.x, y: c.y, aim: c.aim, hfov: c.hfov1, failed: Boolean(c.failed) })), weights, events: log.slice(-40), engineEvents: engine.events().slice(-20), results: results() };
  }

  return { lot, engine, params: P, step, run, results, snapshot, debug: { cars }, get now() { return now; }, cams: { ptz: ptzCams, fixed: fixedCams }, blind: () => (scheduler ? scheduler.blind() : []) };
}
