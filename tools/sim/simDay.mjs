// One simulated Jumu'ah at the Muslim Community Mosque lot, as a generator so
// it can run step by step (the command line report in mcm-timeline.mjs, and
// the browser viewer in tools/sim/viewer). The lot starts about a third full,
// cars arrive along the real driving routes from the entrance and park, a few
// leave, and the lot ends almost full. The app's code
// (src/lib/vision/parkedCars.js) reads the cameras: each camera's position
// worked out from a 4-point link to the plan (clicked points off by up to
// 3 px), cars matched by outline, free only where bare pavement is seen, and a
// ledger of cars parking and leaving.
//
// NOT simulated: the car detector (a car counts as detected when at least
// `vis` of it is in view and it is `minpx` tall), the pavement check (assumed
// to tell pavement from car perfectly) and the tracker (a car seen in two
// looks is known to be the same car). Real misses come on top.
import { assignVehiclesToStalls } from "../../src/lib/vision/lot.js";
import { cameraFromGround, combineReads, createLedger, neighbours, matchByOutline, readSpaces, stallOutlines } from "../../src/lib/vision/parkedCars.js";
import { W, H, hits, camera, coverage, look, makeRand, parkedCar, pathTo, pickType, project, stallById, stalls } from "./simCore.mjs";

/**
 * Cameras from a layout (entries: one view each; views sharing a "unit" are one
 * physical camera), each linked to the plan from 4 clicked points as staff would.
 */
export function linkCameras(layoutViews, { ncams = Infinity, minpx = 20, rand }) {
  const unitOf = (l, i) => l.unit ?? i;
  const units = [...new Set(layoutViews.map(unitOf))].slice(0, ncams);
  const cams = layoutViews.filter((l, i) => units.includes(unitOf(l, i))).map((l, i) => {
    const c = camera(l.x, l.y, l.aim.x, l.aim.y, l.h, l.fov ?? 90);
    c.minpx = l.minpx ?? minpx; c.cov = coverage(c, { minpx: c.minpx }); c.interior = l.interior; c.kind = l.kind; c.unit = unitOf(l, i);
    return c;
  }).filter((c) => c.cov.length >= 4); // a view with too few spaces in it is not linked
  for (const cam of cams) {
    const cov = cam.cov.map((c) => c.stall);
    // 4 spaces spread over the picture (its corners), as staff would click
    const img = cov.map((s) => ({ s, q: project(cam, [s.c.x, s.c.y, 0]) }));
    const pick = (f) => img.reduce((a, b) => (f(b.q) > f(a.q) ? b : a)).s;
    const four = [...new Set([pick((q) => -q.x - q.y), pick((q) => q.x - q.y), pick((q) => q.x + q.y), pick((q) => -q.x + q.y)])];
    while (four.length < 4) { // two corners on one space: add the space farthest from those picked
      const far = img.filter((o) => !four.includes(o.s)).reduce((a, o) => { const d = Math.min(...four.map((s) => { const q = project(cam, [s.c.x, s.c.y, 0]); return Math.hypot(q.x - o.q.x, q.y - o.q.y); })); return d > a.d ? { o, d } : a; }, { o: null, d: -1 }).o;
      if (!far) break;
      four.push(far.s);
    }
    const pairs = four.map((s) => { const q = project(cam, [s.c.x, s.c.y, 0]); return { ground: s.c, image: { x: q.x + (rand() - 0.5) * 6, y: q.y + (rand() - 0.5) * 6 } }; });
    cam.est = cameraFromGround(pairs, { width: W, height: H });
    cam.outlines = cam.est ? stallOutlines(cam.est, cov.map((s) => ({ id: s.id, center: s.c, angle: s.angle }))) : [];
    cam.heightErr = cam.est ? cam.est.centre[2] - cam.p[2] : NaN;
  }
  return cams;
}

/**
 * The day, one second per step. Yields:
 *   { type: "frame", t, cars, parked, ledger }          every `frameEvery` s
 *   { type: "check", t, truth, methods }                at each time in `checks`
 * and returns { stats, cams } at the end.
 */
export function* runDay({ layoutViews, cams: given = null, seed = 3, ncams = Infinity, vis = 0.5, minpx = 20, pavement = true, T = 2400, snap = 120, checks = [1200, 2400], frameEvery = 0, oldEvery = 0 } = {}) {
  const rand = makeRand(seed);
  const cams = given || linkCameras(layoutViews, { ncams, minpx, rand });
  const GEOMS = stalls.map((s) => ({ id: s.id, center: s.c }));
  const ids = stalls.map((s) => s.id);

  const parked = new Map(); // stall id -> car
  for (const s of stalls) if (rand() < 0.35) parked.set(s.id, parkedCar(s, rand));
  const DEPART = 12, target = Math.round(0.96 * stalls.length);
  const ARRIVE = target - parked.size + DEPART;
  const arrivals = Array.from({ length: ARRIVE }, () => 60 + Math.round((T - 180) * Math.sqrt(rand()))).sort((a, b) => a - b); // busier towards prayer time
  const initial = [...parked.keys()];
  const departures = Array.from({ length: DEPART }, () => ({ t: 300 + Math.round(rand() * (T - 600)), id: initial.splice(Math.floor(rand() * initial.length), 1)[0] })).sort((a, b) => a.t - b.t);
  const movers = []; // { car, path, dist, speed, kind: arrive|leave, stall, lastSeen }
  const reserved = new Set();
  const stats = { arrived: 0, parkSeen: 0, parkWrong: 0, lostNear: 0, parkUnseen: 0, left: 0, leaveSeen: 0, leaveWrong: 0 };
  const ledger = createLedger();
  let old = null;

  const poseAlong = (m) => {
    let d = m.dist;
    for (let i = 1; i < m.path.length; i++) {
      const a = m.path[i - 1], b = m.path[i], L = Math.hypot(b.x - a.x, b.y - a.y);
      if (d <= L || i === m.path.length - 1) {
        const k = L ? Math.min(1, d / L) : 1;
        m.car.cx = a.x + (b.x - a.x) * k; m.car.cy = a.y + (b.y - a.y) * k;
        if (L > 0.2) m.car.a = Math.atan2(b.y - a.y, b.x - a.x);
        return d >= L && i === m.path.length - 1;
      }
      d -= L;
    }
    return true;
  };
  const pathLen = (p) => p.slice(1).reduce((a, q, i) => a + Math.hypot(q.x - p[i].x, q.y - p[i].y), 0);
  const allCars = () => [...parked.values(), ...movers.map((m) => m.car)];
  // the camera with the biggest view of this car right now, and its box
  const bestLook = (car) => {
    let best = null;
    const cars = allCars();
    for (const cam of cams) {
      if (!cam.est) continue;
      const b = look(cam, cars, { vis, minpx: cam.minpx ?? minpx, targets: [car] })[0];
      if (b && (!best || b.w * b.h > best.box.w * best.box.h)) best = { cam, box: b };
    }
    return best;
  };
  // the app's previous way: the bottom of each car's box, the space under it, one look; best view decides
  const oldWay = (cars, still) => {
    const best = new Map();
    for (const cam of cams) {
      const cov = coverage(cam, { minpx: cam.minpx ?? minpx });
      const boxes = look(cam, cars, { vis, minpx: cam.minpx ?? minpx, targets: still });
      const hit = assignVehiclesToStalls(cov.map((c) => ({ id: c.id, poly: c.poly })), boxes, "angled");
      for (const c of cov) { const p = best.get(c.id); if (!p || c.area > p.area) best.set(c.id, { area: c.area, taken: hit.has(c.id) }); }
    }
    return new Map(stalls.map((s) => { const v = best.get(s.id); return [s.id, !v ? "unknown" : v.taken ? "occupied" : "free"]; }));
  };

  let ai = 0, di = 0;
  for (let t = 0; t <= T; t++) {
    while (ai < arrivals.length && arrivals[ai] <= t) {
      ai += 1;
      const free = stalls.filter((s) => !parked.has(s.id) && !reserved.has(s.id));
      if (!free.length) continue;
      const s = free[Math.floor(rand() * free.length)];
      reserved.add(s.id);
      const path = pathTo(s);
      movers.push({ car: { stall: s.id, cx: path[0].x, cy: path[0].y, a: 0, ...pickType(rand) }, path, dist: 0, speed: 4, kind: "arrive", stall: s.id, end: pathLen(path) });
    }
    while (di < departures.length && departures[di].t <= t) {
      const { id } = departures[di++];
      const car = parked.get(id);
      if (!car) continue;
      // seen in its space as it starts to pull out: the tracker knew it was parked there
      const seen = bestLook(car);
      const freed = seen ? matchByOutline(seen.cam.outlines, [seen.box]).keys().next().value || null : null;
      parked.delete(id);
      const path = pathTo(stallById.get(id)).reverse();
      movers.push({ car, path, dist: 0, speed: 2, kind: "leave", stall: id, end: Math.min(25, pathLen(path)), freed, firstSeen: null });
      stats.left += 1;
    }
    for (let i = movers.length - 1; i >= 0; i--) {
      const m = movers[i];
      const remaining = m.end - m.dist;
      m.dist += m.kind === "arrive" && remaining < 7 ? 1.2 : m.speed; // slow when pulling in
      const done = poseAlong(m) || m.dist >= m.end;
      if (m.kind === "arrive") {
        const seen = bestLook(m.car);
        if (seen) m.lastSeen = { t, ...seen };
        if (done) {
          movers.splice(i, 1);
          const s = stallById.get(m.stall);
          Object.assign(m.car, { cx: s.c.x, cy: s.c.y, a: s.angle });
          parked.set(m.stall, m.car); reserved.delete(m.stall);
          stats.arrived += 1;
          const now = bestLook(m.car);
          const id = now ? matchByOutline(now.cam.outlines, [now.box]).keys().next().value : null;
          if (id) { ledger.parked(id, t * 1000, neighbours(GEOMS, id)); stats.parkSeen += 1; if (id !== m.stall) stats.parkWrong += 1; }
          else if (m.lastSeen && t - m.lastSeen.t <= 20) {
            // lost from sight near some spaces: those can no longer be promised free
            const b = m.lastSeen.box, g = m.lastSeen.cam.est.toGround({ x: b.x + b.w / 2, y: b.y + b.h });
            ledger.lostNear(stalls.filter((x) => Math.hypot(x.c.x - g.x, x.c.y - g.y) < 8).map((x) => x.id), t * 1000);
            stats.lostNear += 1;
          } else stats.parkUnseen += 1;
        }
      } else {
        if (!m.freed && !m.firstSeen && m.dist <= 8) {
          const seen = bestLook(m.car);
          if (seen) { m.firstSeen = true; m.freed = matchByOutline(seen.cam.outlines, [seen.box]).keys().next().value || null; }
        }
        if (done) {
          movers.splice(i, 1);
          if (m.freed) { ledger.left(m.freed, t * 1000); stats.leaveSeen += 1; if (m.freed !== m.stall) stats.leaveWrong += 1; }
        }
      }
    }
    // a look at the whole lot every `snap` seconds (parked cars; cars driving can still hide them)
    let combined = null;
    if (t % snap === 0) {
      const cars = allCars(), still = [...parked.values()];
      // the pavement check: the picture at a ground point shows bare pavement when no car (found or not) is in the way
      const reads = cams.filter((c) => c.est).map((cam) => readSpaces(cam.est, cam.outlines, look(cam, cars, { vis, minpx: cam.minpx ?? minpx, targets: still }),
        { looksEmpty: pavement ? (q) => !cars.some((o) => Math.hypot(o.cx - q[0], o.cy - q[1]) < 40 && hits(o, q, cam.p)) : null }).verdicts);
      combined = combineReads(reads);
      ledger.observe(combined, t * 1000);
      if (oldEvery && t % oldEvery === 0) old = oldWay(cars, still);
      if (checks.includes(t)) {
        const snapshot = new Map(ids.map((id) => { const v = combined.get(id)?.verdict; return [id, v === "taken" ? "occupied" : v === "free" ? "free" : "unknown"]; }));
        const ledgerNow = new Map([...ledger.statuses(ids, t * 1000)].map(([id, v]) => [id, v.status]));
        yield { type: "check", t, truth: new Set(parked.keys()), methods: { old: oldWay(cars, still), snapshot, ledger: ledgerNow }, cars, still };
      }
    }
    if (frameEvery && t % frameEvery === 0) {
      yield {
        type: "frame", t,
        cars: allCars().map((c) => ({ x: c.cx, y: c.cy, a: c.a, L: c.L, Wd: c.Wd, Hh: c.Hh, stall: c.stall, moving: !parked.has(c.stall) || parked.get(c.stall) !== c })),
        parked: [...parked.keys()],
        ledger: Object.fromEntries([...ledger.statuses(ids, t * 1000)].map(([id, v]) => [id, v.status])),
        old: old && Object.fromEntries(old),
        stats: { ...stats },
      };
    }
  }
  return { stats, cams };
}
