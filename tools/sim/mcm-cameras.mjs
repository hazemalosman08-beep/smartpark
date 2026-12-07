// Camera simulation for a lot built in the app (default: Muslim Community
// Mosque, the built-in lot). Parks cars of real sizes in the plan's spaces,
// looks at them from cameras on poles around the lot, and runs the app's own
// car -> space matching (assignVehiclesToStalls) on what each camera sees.
//
// What it measures: camera placement, hidden cars (one car behind another),
// cars put in the wrong space by the camera angle, and overlapping cameras.
// What it does NOT measure: the car detector itself. A car counts as detected
// when at least VIS of it is in view and it is at least MINPX tall in the
// picture. Real detector misses come on top of these numbers.
//
//   node tools/sim/mcm-cameras.mjs [--height 6] [--max 8] [--fov 90] [--vis 0.5] [--minpx 20] [--scenes 10]
import { builtInLots } from "../../src/lib/builtInLots.js";
import { assignVehiclesToStalls, deriveLot, normalizeCalibration } from "../../src/lib/vision/lot.js";

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? Number(process.argv[i + 1]) : d; };
const MATCH = process.argv.includes("--expected") ? "expected" : "footprint";
const HEIGHT = arg("height", 6), MAX = arg("max", 8), FOV = arg("fov", 90), VIS = arg("vis", 0.5), MINPX = arg("minpx", 20), SCENES = arg("scenes", 10);
const W = 3840, H = 2160, FX = (W / 2) / Math.tan((FOV * Math.PI) / 360); // 4K camera

// Seeded random numbers, so every run is the same.
let seed = 1;
const rand = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);

// ---- the lot, in metres ----
const feed = builtInLots()[0];
const lot = deriveLot(normalizeCalibration(feed.calibration));
const mpu = feed.auto.mpu;
const stalls = lot.stalls.map((s) => {
  const p = s.poly.map((q) => ({ x: q.x * mpu, y: q.y * mpu }));
  const c = { x: p.reduce((a, q) => a + q.x, 0) / 4, y: p.reduce((a, q) => a + q.y, 0) / 4 };
  const e1 = Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y), e2 = Math.hypot(p[2].x - p[1].x, p[2].y - p[1].y);
  const along = e1 > e2 ? [p[0], p[1]] : [p[1], p[2]]; // the long side: the way a car parks
  return { id: s.id, label: s.label, poly: p, c, angle: Math.atan2(along[1].y - along[0].y, along[1].x - along[0].x) };
});

// ---- vehicles: a typical US mix (approximate sizes, metres) ----
const TYPES = [
  { p: 0.45, L: 4.7, Wd: 1.85, Hh: 1.45 }, // sedan / hatchback
  { p: 0.40, L: 4.8, Wd: 1.95, Hh: 1.75 }, // SUV / crossover
  { p: 0.15, L: 5.6, Wd: 2.05, Hh: 1.95 }, // pickup / van
];
const pickType = () => { let r = rand(); for (const t of TYPES) { if ((r -= t.p) <= 0) return t; } return TYPES[0]; };
function scene(occupancy) {
  const cars = [];
  for (const s of stalls) {
    if (rand() >= occupancy) continue;
    const t = pickType(), j = (rand() - 0.5) * 0.5, k = (rand() - 0.5) * 0.8, a = s.angle + (rand() - 0.5) * 0.1;
    // parked a little off-centre and a little crooked, as people do
    cars.push({ stall: s.id, cx: s.c.x + Math.cos(s.angle) * k - Math.sin(s.angle) * j, cy: s.c.y + Math.sin(s.angle) * k + Math.cos(s.angle) * j, a, ...t });
  }
  return cars;
}

// ---- camera ----
function camera(px, py, tx, ty, h = HEIGHT) {
  const f = norm([tx - px, ty - py, -h]);
  const r = norm(cross(f, [0, 0, 1])), u = cross(r, f);
  return { p: [px, py, h], f, r, u, aim: { x: tx, y: ty } };
}
function project(cam, q) {
  const d = [q[0] - cam.p[0], q[1] - cam.p[1], q[2] - cam.p[2]];
  const z = dot(d, cam.f);
  if (z < 0.5) return null;
  return { x: W / 2 + (FX * dot(d, cam.r)) / z, y: H / 2 - (FX * dot(d, cam.u)) / z };
}
const inFrame = (q) => q && q.x >= 0 && q.x <= W && q.y >= 0 && q.y <= H;

// Points over a car's roof and sides (with outward normals and the area each
// stands for), in world metres; a face's points run right to its edges, so
// the box drawn through the visible ones is the size a detector would draw.
function carPoints(car) {
  const out = [], ca = Math.cos(car.a), sa = Math.sin(car.a);
  const w = (lx, ly, z, n, area) => ({ q: [car.cx + lx * ca - ly * sa, car.cy + lx * sa + ly * ca, z], n: [n[0] * ca - n[1] * sa, n[0] * sa + n[1] * ca, n[2]], area });
  const hl = car.L / 2, hw = car.Wd / 2, e = 0.03, N = 6, M = 4;
  const lin = (a, b, i, n) => a + ((b - a) * i) / (n - 1);
  for (let i = 0; i < N; i++) for (let k = 0; k < M; k++) out.push(w(lin(-hl + e, hl - e, i, N), lin(-hw + e, hw - e, k, M), car.Hh, [0, 0, 1], (car.L * car.Wd) / (N * M)));
  for (const side of [-1, 1]) for (let i = 0; i < N; i++) for (let k = 0; k < M; k++) out.push(w(lin(-hl + e, hl - e, i, N), side * hw, lin(e, car.Hh - e, k, M), [0, side, 0], (car.L * car.Hh) / (N * M)));
  for (const end of [-1, 1]) for (let i = 0; i < M; i++) for (let k = 0; k < M; k++) out.push(w(end * hl, lin(-hw + e, hw - e, i, M), lin(e, car.Hh - e, k, M), [end, 0, 0], (car.Wd * car.Hh) / (M * M)));
  return out;
}
// Does the segment from a to b pass through the car (an oriented box)?
function hits(car, a, b) {
  const ca = Math.cos(-car.a), sa = Math.sin(-car.a);
  const loc = (q) => [(q[0] - car.cx) * ca - (q[1] - car.cy) * sa, (q[0] - car.cx) * sa + (q[1] - car.cy) * ca, q[2]];
  const A = loc(a), B = loc(b), d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
  const lo = [-car.L / 2, -car.Wd / 2, 0], hi = [car.L / 2, car.Wd / 2, car.Hh];
  let t0 = 0, t1 = 1;
  for (let i = 0; i < 3; i++) {
    if (Math.abs(d[i]) < 1e-9) { if (A[i] < lo[i] || A[i] > hi[i]) return false; continue; }
    let ta = (lo[i] - A[i]) / d[i], tb = (hi[i] - A[i]) / d[i];
    if (ta > tb) [ta, tb] = [tb, ta];
    t0 = Math.max(t0, ta); t1 = Math.min(t1, tb);
    if (t0 > t1) return false;
  }
  return true;
}

// What one camera sees: a box per detected car (the visible part of it).
function look(cam, cars) {
  const boxes = [];
  const near = (car) => { // cars near the line from the camera (quick filter)
    const vx = car.cx - cam.p[0], vy = car.cy - cam.p[1];
    return { car, d: Math.hypot(vx, vy) };
  };
  const list = cars.map(near);
  for (const { car, d } of list) {
    // each point weighted by how much of the car's outline it makes up from here
    const pts = carPoints(car).map((s) => { const v = norm([cam.p[0] - s.q[0], cam.p[1] - s.q[1], cam.p[2] - s.q[2]]); return { ...s, wt: s.area * dot(s.n, v) }; }).filter((s) => s.wt > 0);
    if (!pts.length) continue;
    const total = pts.reduce((a, s) => a + s.wt, 0);
    let seen = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    // only cars closer to the camera than this one (plus a margin) can hide it
    const blockers = list.filter((o) => o.car !== car && o.d < d + 3).map((o) => o.car);
    for (const s of pts) {
      const from = [s.q[0] + s.n[0] * 0.02, s.q[1] + s.n[1] * 0.02, s.q[2] + s.n[2] * 0.02];
      const pr = project(cam, s.q);
      if (!inFrame(pr)) continue;
      if (blockers.some((o) => hits(o, from, cam.p))) continue;
      seen += s.wt;
      x0 = Math.min(x0, pr.x); y0 = Math.min(y0, pr.y); x1 = Math.max(x1, pr.x); y1 = Math.max(y1, pr.y);
    }
    if (seen / total < VIS || y1 - y0 < MINPX) continue;
    boxes.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0, stall: car.stall, score: 0.9 });
  }
  return boxes;
}
// The spaces a camera can read: wholly in its picture, and close enough that a car there is big enough.
function coverage(cam) {
  const out = [];
  for (const s of stalls) {
    const poly = s.poly.map((q) => project(cam, [q.x, q.y, 0]));
    if (!poly.every(inFrame)) continue;
    const top = project(cam, [s.c.x, s.c.y, 1.45]), bottom = project(cam, [s.c.x, s.c.y, 0]);
    if (!top || !bottom || Math.abs(bottom.y - top.y) < MINPX) continue;
    const area = Math.abs(poly.reduce((a, p, i) => { const q = poly[(i + 1) % 4]; return a + p.x * q.y - q.x * p.y; }, 0)) / 2;
    // where a typical parked car in this space shows in the picture (its whole outline)
    const ca = Math.cos(s.angle), sa = Math.sin(s.angle), xs = [], ys = [];
    for (const lx of [-2.35, 2.35]) for (const ly of [-0.93, 0.93]) for (const z of [0, 1.6]) {
      const q = project(cam, [s.c.x + lx * ca - ly * sa, s.c.y + lx * sa + ly * ca, z]);
      if (q) { xs.push(q.x); ys.push(q.y); }
    }
    const expect = { x0: Math.min(...xs), y0: Math.min(...ys), x1: Math.max(...xs), y1: Math.max(...ys) };
    out.push({ id: s.id, poly, area, expect, stall: s });
  }
  return out;
}

// Run the app's matching per camera, then one answer per space: the camera
// with the biggest view of that space decides.
function read(cams, cars) {
  const best = new Map(); // stall id -> { area, taken }
  for (const cam of cams) {
    const cov = cam.cov;
    if (!cov.length) continue;
    const boxes = look(cam, cars);
    const hit = MATCH === "expected" ? matchExpected(cov, boxes) : assignVehiclesToStalls(cov.map((c) => ({ id: c.id, poly: c.poly })), boxes, "angled");
    if (MATCH !== "expected") {
      for (const c of cov) {
        const prev = best.get(c.id);
        if (!prev || c.area > prev.area) best.set(c.id, { area: c.area, taken: hit.has(c.id) });
      }
      continue;
    }
    // Free only where the camera sees the space's empty ground; ground hidden
    // behind a car it found (a typical SUV standing in that car's space) is unknown.
    const blockers = [...hit.keys()].map((id) => { const s = stalls.find((x) => x.id === id); return { cx: s.c.x, cy: s.c.y, a: s.angle, L: 4.8, Wd: 1.95, Hh: 1.75 }; });
    for (const c of cov) {
      const prev = best.get(c.id) || { taken: false, freeSeen: false, any: false };
      prev.any = true;
      if (hit.has(c.id)) prev.taken = true;
      else if (groundSeen(cam, c.stall, blockers) >= 0.6) prev.freeSeen = true;
      best.set(c.id, prev);
    }
  }
  if (MATCH === "expected") for (const v of best.values()) v.unknown = !v.taken && !v.freeSeen;
  return best;
}
function groundSeen(cam, s, blockers) {
  const ca = Math.cos(s.angle), sa = Math.sin(s.angle);
  const near = blockers.filter((b) => Math.hypot(b.cx - s.c.x, b.cy - s.c.y) > 0.5);
  let seen = 0, n = 0;
  for (const lx of [-1.8, -0.9, 0, 0.9, 1.8]) for (const ly of [-0.7, 0, 0.7]) {
    const q = [s.c.x + lx * ca - ly * sa, s.c.y + lx * sa + ly * ca, 0.02];
    n += 1;
    if (!near.some((b) => hits(b, q, cam.p))) seen += 1;
  }
  return seen / n;
}
function score(cams, occupancy, scenes = SCENES) {
  const t = { spaces: 0, covered: 0, takenShownFree: 0, freeShownTaken: 0, shownFree: 0, reallyFree: 0 };
  for (let i = 0; i < scenes; i++) {
    const cars = scene(occupancy), taken = new Set(cars.map((c) => c.stall));
    const r = read(cams, cars);
    t.spaces += stalls.length; t.covered += [...r.values()].filter((v) => !v.unknown).length;
    for (const s of stalls) {
      const v = r.get(s.id);
      if (!taken.has(s.id)) t.reallyFree += 1;
      if (!v || v.unknown) continue;
      if (!v.taken) t.shownFree += 1;
      if (!v.taken && taken.has(s.id)) t.takenShownFree += 1;
      if (v.taken && !taken.has(s.id)) t.freeShownTaken += 1;
    }
  }
  const per = (x) => x / scenes;
  return {
    covered: t.covered / t.spaces,
    shownFree: per(t.shownFree),
    reallyFree: per(t.reallyFree),
    takenShownFree: per(t.takenShownFree),
    freeShownTaken: per(t.freeShownTaken),
    trustFree: t.shownFree ? 1 - t.takenShownFree / t.shownFree : 1,
  };
}

// ---- camera spots: poles every 10 m around each lot area, aimed at half-rows ----
const rows = {};
for (const s of stalls) (rows[s.label.replace(/\d+/g, "")] ||= []).push(s);
const targets = [];
for (const r of Object.values(rows)) {
  r.sort((a, b) => a.c.x - b.c.x);
  for (const half of [r.slice(0, r.length / 2), r.slice(r.length / 2)]) {
    targets.push({ x: half.reduce((a, s) => a + s.c.x, 0) / half.length, y: half.reduce((a, s) => a + s.c.y, 0) / half.length });
  }
}
const areas = [];
for (const r of Object.values(rows)) {
  const xs = r.flatMap((s) => s.poly.map((q) => q.x)), ys = r.flatMap((s) => s.poly.map((q) => q.y));
  const key = Math.min(...xs) > 120 ? "east" : "front";
  const a = (areas.find((x) => x.key === key) || areas[areas.push({ key, x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }) - 1]);
  a.x0 = Math.min(a.x0, ...xs); a.y0 = Math.min(a.y0, ...ys); a.x1 = Math.max(a.x1, ...xs); a.y1 = Math.max(a.y1, ...ys);
}
const spots = [];
for (const a of areas) {
  const m = 2, X0 = a.x0 - m, Y0 = a.y0 - m, X1 = a.x1 + m, Y1 = a.y1 + m;
  for (let x = X0; x <= X1 + 0.1; x += 10) { spots.push({ x, y: Y0 }); spots.push({ x, y: Y1 }); }
  for (let y = Y0 + 10; y < Y1; y += 10) { spots.push({ x: X0, y }); spots.push({ x: X1, y }); }
}
const candidates = [];
for (const s of spots) for (const t of targets) {
  if (Math.hypot(t.x - s.x, t.y - s.y) < 8) continue;
  const cam = camera(s.x, s.y, t.x, t.y);
  cam.cov = coverage(cam);
  if (cam.cov.length) candidates.push(cam);
}

// Greedy: each new camera is the one that adds the most spaces whose car it
// sees clearly on a full day (Jumu'ah, 97% taken).
seed = 7;
const full = scene(0.97);
const fullStalls = new Set(full.map((c) => c.stall));
const goodOf = new Map();
for (const cam of candidates) {
  const covered = new Set(cam.cov.map((c) => c.id));
  const seen = new Set(look(cam, full).map((b) => b.stall).filter((id) => covered.has(id)));
  // a covered space that is empty on this day counts as readable too
  for (const id of covered) if (!fullStalls.has(id)) seen.add(id);
  goodOf.set(cam, seen);
}
const chosen = [], good = new Set();
console.log(`Muslim Community Mosque: ${stalls.length} spaces · cameras ${HEIGHT} m up, 4K, ${FOV}° lens · detected = ≥${Math.round(VIS * 100)}% of the car in view and ≥${MINPX} px tall`);
console.log(`${candidates.length} camera spots tried (poles every 10 m around the lot)\n`);
console.log("cams | spaces seen | Jumu'ah (97% full): shown free / of them really taken | 60% full: wrong calls (taken shown free, free shown taken)");
for (let n = 1; n <= MAX; n++) {
  let pick = null, gain = -1;
  for (const cam of candidates) {
    if (chosen.includes(cam)) continue;
    let g = 0; for (const id of goodOf.get(cam)) if (!good.has(id)) g += 1;
    if (g > gain) { gain = g; pick = cam; }
  }
  if (!pick || gain <= 0) break;
  chosen.push(pick); for (const id of goodOf.get(pick)) good.add(id);
  seed = 100;
  const j = score(chosen, 0.97), q = score(chosen, 0.6);
  console.log(`${String(n).padStart(4)} | ${(j.covered * 100).toFixed(0).padStart(4)}% | shown free ${j.shownFree.toFixed(1)} (really free in view ${(j.reallyFree * j.covered).toFixed(1)}), really taken ${j.takenShownFree.toFixed(1)} → free spaces right ${(j.trustFree * 100).toFixed(0)}% | ${q.takenShownFree.toFixed(1)} + ${q.freeShownTaken.toFixed(1)} per ${stalls.length} spaces`);
}
console.log("\nCameras (x, y in metres on the plan; aimed at):");
for (const c of chosen) console.log(`  pole at (${c.p[0].toFixed(0)}, ${c.p[1].toFixed(0)}) → (${c.aim.x.toFixed(0)}, ${c.aim.y.toFixed(0)}), sees ${c.cov.length} spaces`);

function norm(v) { const l = Math.hypot(...v); return v.map((x) => x / l); }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

// Match by where a parked car's whole outline would be: a partly hidden car
// still shows its roof, so its box's top edge and centre line up with the
// space it is in, even when its bottom (the wheels) is hidden.
function matchExpected(cov, boxes) {
  const pairs = [];
  for (const c of cov) {
    const e = c.expect, ew = e.x1 - e.x0, eh = e.y1 - e.y0;
    for (const b of boxes) {
      const dx = Math.abs(b.x + b.w / 2 - (e.x0 + e.x1) / 2) / ew;
      const dTop = Math.abs(b.y - e.y0) / eh;
      const below = Math.max(0, b.y + b.h - e.y1) / eh; // a box reaching past the space's bottom is a car in front
      const cost = dx + dTop + 2 * below;
      if (cost < 0.6) pairs.push({ c, b, cost });
    }
  }
  pairs.sort((a, b) => a.cost - b.cost);
  const used = new Set(), out = new Map();
  for (const p of pairs) {
    if (out.has(p.c.id) || used.has(p.b)) continue;
    used.add(p.b); out.set(p.c.id, { vehicle: p.b, score: 1 - p.cost });
  }
  return out;
}
