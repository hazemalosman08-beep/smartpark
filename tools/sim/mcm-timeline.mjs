// A Jumu'ah at the Muslim Community Mosque lot, second by second: the lot
// starts about a third full, cars arrive along the real driving routes from
// the entrance and park, a few leave, and the lot ends almost full. Cameras on
// poles watch. Three ways of reading the lot are compared at half time and at
// the peak:
//   old       the app's current matching (bottom of each car's box), one look
//   snapshot  outline matching + "free only where the empty ground is seen", one look
//   ledger    snapshot + following cars as they park and leave (the new app code)
// The new app code (src/lib/vision/parkedCars.js) does the work, with each
// camera's position worked out from a 4-point link to the plan (clicked
// points off by up to 3 px), as staff would set it up.
//
// NOT simulated: the car detector (a car counts as detected when at least
// --vis of it is in view and it is --minpx tall) and the tracker (a car seen
// in two looks is known to be the same car). Real misses come on top.
//
//   node tools/sim/mcm-timeline.mjs [--height 12] [--cams 6] [--vis 0.5] [--minpx 20] [--seed 3]
import { readFileSync, writeFileSync } from "node:fs";
import { assignVehiclesToStalls } from "../../src/lib/vision/lot.js";
import { cameraFromGround, combineReads, createLedger, neighbours, matchByOutline, readSpaces, stallOutlines } from "../../src/lib/vision/parkedCars.js";
import { W, H, hits, camera, candidateCameras, chooseCameras, coverage, look, makeRand, parkedCar, pathTo, pickType, project, stallById, stalls } from "./simCore.mjs";

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? Number(process.argv[i + 1]) : d; };
const PAVEMENT = !process.argv.includes("--no-pavement");
const DUMP = (() => { const i = process.argv.indexOf("--dump"); return i > 0 ? process.argv[i + 1] : null; })();
const HEIGHT = arg("height", 12), NCAMS = arg("cams", 6), VIS = arg("vis", 0.5), MINPX = arg("minpx", 20), SEED = arg("seed", 3);
const T = 2400, SNAP = 120, CHECK = [1200, 2400];
const rand = makeRand(SEED);

// ---- cameras, and each one's position as the app works it out from 4 clicked points ----
const LAYOUT = (() => { const i = process.argv.indexOf("--layout"); return i > 0 ? process.argv[i + 1] : null; })();
// a layout entry is one view; views sharing a "unit" are one physical camera (a 360° fisheye seen as 4 views); --cams counts units
const layoutViews = LAYOUT ? JSON.parse(readFileSync(LAYOUT, "utf8")) : null;
const unitOf = (l, i) => l.unit ?? i;
const units = layoutViews ? [...new Set(layoutViews.map(unitOf))].slice(0, NCAMS) : null;
const cams = LAYOUT
  ? layoutViews.filter((l, i) => units.includes(unitOf(l, i))).map((l, i) => { const c = camera(l.x, l.y, l.aim.x, l.aim.y, l.h, l.fov ?? 90); c.minpx = l.minpx ?? MINPX; c.cov = coverage(c, { minpx: c.minpx }); c.interior = l.interior; c.kind = l.kind; c.unit = unitOf(l, i); return c; }).filter((c) => c.cov.length >= 4) // a view with too few spaces in it is not linked
  : chooseCameras(candidateCameras(HEIGHT, { minpx: MINPX }), NCAMS, { vis: VIS, minpx: MINPX });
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

const GEOMS = stalls.map((s) => ({ id: s.id, center: s.c }));

// ---- the day ----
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
const checkpoints = [];

function poseAlong(m) {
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
}
const pathLen = (p) => p.slice(1).reduce((a, q, i) => a + Math.hypot(q.x - p[i].x, q.y - p[i].y), 0);
const allCars = () => [...parked.values(), ...movers.map((m) => m.car)];
// The camera with the biggest view of this car right now, and its box.
function bestLook(car) {
  let best = null;
  for (const cam of cams) {
    if (!cam.est) continue;
    const b = look(cam, allCars(), { vis: VIS, minpx: cam.minpx ?? MINPX, targets: [car] })[0];
    if (b && (!best || b.w * b.h > best.box.w * best.box.h)) best = { cam, box: b };
  }
  return best;
}

let ai = 0, di = 0;
for (let t = 0; t <= T; t++) {
  // new arrivals and departures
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
    let freed = null;
    if (seen) freed = matchByOutline(seen.cam.outlines, [seen.box]).keys().next().value || null;
    parked.delete(id);
    const path = pathTo(stallById.get(id)).reverse();
    movers.push({ car, path, dist: 0, speed: 2, kind: "leave", stall: id, end: Math.min(25, pathLen(path)), freed, firstSeen: null });
    stats.left += 1;
  }
  // everyone driving moves on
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
  // a look at the whole lot every 2 minutes (parked cars; cars driving can still hide them)
  if (t % SNAP === 0) {
    const cars = allCars(), still = [...parked.values()];
    // the pavement check: the picture at a ground point shows bare pavement when no car (found or not) is in the way
    const reads = cams.filter((c) => c.est).map((cam) => readSpaces(cam.est, cam.outlines, look(cam, cars, { vis: VIS, minpx: cam.minpx ?? MINPX, targets: still }),
      { looksEmpty: PAVEMENT ? (q) => !cars.some((o) => Math.hypot(o.cx - q[0], o.cy - q[1]) < 40 && hits(o, q, cam.p)) : null }).verdicts);
    const combined = combineReads(reads);
    ledger.observe(combined, t * 1000);
    if (CHECK.includes(t)) {
      const truth = new Set(parked.keys());
      const ids = stalls.map((s) => s.id);
      const snapshot = new Map(ids.map((id) => { const v = combined.get(id)?.verdict; return [id, v === "taken" ? "occupied" : v === "free" ? "free" : "unknown"]; }));
      const ledgerNow = new Map([...ledger.statuses(ids, t * 1000)].map(([id, v]) => [id, v.status]));
      checkpoints.push({ t, truth, methods: { old: oldWay(cars, still), snapshot, ledger: ledgerNow } });
      if (t === T && DUMP) dump(cars, still, checkpoints[checkpoints.length - 1]);
    }
  }
}

// The app's current way: the bottom of each car's box, the space under it, one look; best view decides.
function oldWay(cars, still) {
  const best = new Map();
  for (const cam of cams) {
    const cov = coverage(cam, { minpx: cam.minpx ?? MINPX });
    const boxes = look(cam, cars, { vis: VIS, minpx: cam.minpx ?? MINPX, targets: still });
    const hit = assignVehiclesToStalls(cov.map((c) => ({ id: c.id, poly: c.poly })), boxes, "angled");
    for (const c of cov) { const p = best.get(c.id); if (!p || c.area > p.area) best.set(c.id, { area: c.area, taken: hit.has(c.id) }); }
  }
  return new Map(stalls.map((s) => { const v = best.get(s.id); return [s.id, !v ? "unknown" : v.taken ? "occupied" : "free"]; }));
}

// ---- report ----
console.log(`Jumu'ah at the Muslim Community Mosque lot (${stalls.length} spaces): ${LAYOUT ? `${units.length} cameras from ${LAYOUT} (${units.map((u) => { const v = cams.filter((c) => c.unit === u); return `${v[0].kind || "4K 90°"} ${v[0].p[2]} m`; }).join(", ")})` : `${cams.length} cameras ${HEIGHT} m up, 4K, 90° lens`}`);
console.log(PAVEMENT ? "Free needs the picture at the space's ground to look like bare pavement (assumed to tell pavement from car perfectly)" : "No pavement check: free = ground not behind a car the camera found");
console.log(`Detection rule: ≥${Math.round(VIS * 100)}% of a car in view and ≥${MINPX} px tall. Camera height worked out from the 4 clicked points: off by ${cams.map((c) => c.heightErr.toFixed(2)).join(", ")} m`);
console.log(`Cars arriving: ${stats.arrived} (seen parking ${stats.parkSeen}, ${stats.parkWrong} of them put in the wrong space; lost from sight near their space ${stats.lostNear}; never seen parking ${stats.parkUnseen}); leaving: ${stats.left} (seen leaving ${stats.leaveSeen}, wrong space ${stats.leaveWrong})\n`);
for (const c of checkpoints) {
  const reallyFree = stalls.filter((s) => !c.truth.has(s.id)).length;
  console.log(`t = ${c.t / 60} min: ${c.truth.size} taken, ${reallyFree} really free`);
  console.log("  method    | shown free | of them really taken | really free spaces shown free | unknown | shown taken but free");
  for (const [name, st] of Object.entries(c.methods)) {
    let shownFree = 0, bad = 0, found = 0, unknown = 0, falseTaken = 0;
    for (const s of stalls) {
      const v = st.get(s.id), taken = c.truth.has(s.id);
      if (v === "unknown" || !v) { unknown += 1; continue; }
      if (v === "free") { shownFree += 1; if (taken) bad += 1; else found += 1; }
      if (v === "occupied" && !taken) falseTaken += 1;
    }
    console.log(`  ${name.padEnd(9)} | ${String(shownFree).padStart(10)} | ${String(bad).padStart(20)} | ${String(found).padStart(29)} | ${String(unknown).padStart(7)} | ${String(falseTaken).padStart(20)}`);
  }
  console.log("");
}

// Everything the pictures need, at the peak: the lot, cameras, each method's
// reading, and one camera's view (every car's outline, what it detected).
function dump(cars, still, c) {
  const box3 = (car) => { const ca = Math.cos(car.a), sa = Math.sin(car.a), out = []; for (const lx of [-car.L / 2, car.L / 2]) for (const ly of [-car.Wd / 2, car.Wd / 2]) for (const z of [0, car.Hh]) out.push([car.cx + lx * ca - ly * sa, car.cy + lx * sa + ly * ca, z]); return out; };
  const views = cams.map((cam) => {
    const boxes = look(cam, cars, { vis: VIS, minpx: cam.minpx ?? MINPX, targets: still });
    const found = new Set(boxes.map((b) => b.car));
    const shapes = cars.map((car) => ({ d: Math.hypot(car.cx - cam.p[0], car.cy - cam.p[1]), pts: box3(car).map((q) => project(cam, q)), found: found.has(car), Hh: car.Hh })).filter((x) => x.pts.every(Boolean)).sort((a, b) => b.d - a.d);
    const lines = stalls.map((s) => s.poly.map((q) => project(cam, [q.x, q.y, 0]))).filter((p) => p.every(Boolean));
    return { p: cam.p, aim: cam.aim, interior: cam.interior, unit: cam.unit, kind: cam.kind, cov: cam.cov.length, shapes, boxes: boxes.map(({ x, y, w, h }) => ({ x, y, w, h })), lines };
  });
  writeFileSync(DUMP, JSON.stringify({ W, H, height: HEIGHT, stalls: stalls.map((s) => ({ id: s.id, label: s.label, poly: s.poly })), truth: [...c.truth], methods: Object.fromEntries(Object.entries(c.methods).map(([k, m]) => [k, [...m]])), views }));
}
