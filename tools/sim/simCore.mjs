// Shared pieces of the camera simulations: the lot in metres, cars of real
// sizes, pinhole cameras, and what a camera sees (with cars hiding cars).
//
// The car detector is NOT simulated: a car counts as detected when at least
// `vis` of its outline is in view and it is at least `minpx` tall in the
// picture. Real detector misses come on top of every number these produce.
import { builtInLots } from "../../src/lib/builtInLots.js";
import { buildLaneGraph, deriveLot, normalizeCalibration, routeToStall } from "../../src/lib/vision/lot.js";

export let W = 3840, H = 2160; // 4K camera (8K: setResolution(7680, 4320))
/** The picture size every camera made after this call uses (live: importers see the new values). */
export function setResolution(w, h) { W = w; H = h; }

export function makeRand(seed = 1) {
  let s = seed;
  const r = () => ((s = (s * 1664525 + 1013904223) % 4294967296) / 4294967296);
  r.reseed = (v) => { s = v; };
  return r;
}

// ---- the lot (Muslim Community Mosque, built into the app), in metres ----
const feed = builtInLots()[0];
export const lot = deriveLot(normalizeCalibration(feed.calibration));
export const mpu = feed.auto.mpu;
export const graph = buildLaneGraph(lot.lanes);
export const stalls = lot.stalls.map((s) => {
  const p = s.poly.map((q) => ({ x: q.x * mpu, y: q.y * mpu }));
  const c = { x: p.reduce((a, q) => a + q.x, 0) / 4, y: p.reduce((a, q) => a + q.y, 0) / 4 };
  const e1 = Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y), e2 = Math.hypot(p[2].x - p[1].x, p[2].y - p[1].y);
  const along = e1 > e2 ? [p[0], p[1]] : [p[1], p[2]]; // the long side: the way a car parks
  return { id: s.id, label: s.label, poly: p, c, angle: Math.atan2(along[1].y - along[0].y, along[1].x - along[0].x), plan: s };
});
export const stallById = new Map(stalls.map((s) => [s.id, s]));

/** The driving path from the lot entrance to a space, in metres, ending at the space's centre. */
export function pathTo(stall) {
  const route = routeToStall(lot, graph, stall.plan) || [];
  const pts = (route.points || route).map((q) => ({ x: q.x * mpu, y: q.y * mpu }));
  pts.push({ x: stall.c.x, y: stall.c.y });
  return pts;
}

// ---- vehicles: a typical US mix (approximate sizes, metres) ----
export const TYPES = [
  { p: 0.45, L: 4.7, Wd: 1.85, Hh: 1.45 }, // sedan / hatchback
  { p: 0.40, L: 4.8, Wd: 1.95, Hh: 1.75 }, // SUV / crossover
  { p: 0.15, L: 5.6, Wd: 2.05, Hh: 1.95 }, // pickup / van
];
export function pickType(rand) { let r = rand(); for (const t of TYPES) { if ((r -= t.p) <= 0) return t; } return TYPES[0]; }
/** A car parked in a space: a little off-centre and a little crooked, as people park. */
export function parkedCar(s, rand, type = pickType(rand)) {
  const j = (rand() - 0.5) * 0.5, k = (rand() - 0.5) * 0.8, a = s.angle + (rand() - 0.5) * 0.1;
  return { stall: s.id, cx: s.c.x + Math.cos(s.angle) * k - Math.sin(s.angle) * j, cy: s.c.y + Math.sin(s.angle) * k + Math.cos(s.angle) * j, a, ...type };
}
export function scene(occupancy, rand) {
  const cars = [];
  for (const s of stalls) if (rand() < occupancy) cars.push(parkedCar(s, rand));
  return cars;
}

// ---- camera ----
export function camera(px, py, tx, ty, h, fov = 90) {
  const f = norm([tx - px, ty - py, -h]);
  const r = norm(cross(f, [0, 0, 1])), u = cross(r, f);
  return { p: [px, py, h], f, r, u, aim: { x: tx, y: ty }, fx: (W / 2) / Math.tan((fov * Math.PI) / 360) };
}
export function project(cam, q) {
  const d = [q[0] - cam.p[0], q[1] - cam.p[1], q[2] - cam.p[2]];
  const z = dot(d, cam.f);
  if (z < 0.5) return null;
  return { x: W / 2 + (cam.fx * dot(d, cam.r)) / z, y: H / 2 - (cam.fx * dot(d, cam.u)) / z };
}
export const inFrame = (q) => q && q.x >= 0 && q.x <= W && q.y >= 0 && q.y <= H;

// Points over a car's roof and sides (outward normals, the area each stands
// for); a face's points run to its edges, so the box through the visible ones
// is the size a detector would draw.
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
export function hits(car, a, b) {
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

/**
 * What one camera sees of `targets` (default: all cars), with every car in
 * `cars` able to hide them: a box per detected car (around its visible part).
 */
export function look(cam, cars, { vis = 0.5, minpx = 20, targets = cars } = {}) {
  const boxes = [];
  const dOf = (car) => Math.hypot(car.cx - cam.p[0], car.cy - cam.p[1]);
  for (const car of targets) {
    const d = dOf(car);
    const pts = carPoints(car).map((s) => { const v = norm([cam.p[0] - s.q[0], cam.p[1] - s.q[1], cam.p[2] - s.q[2]]); return { ...s, wt: s.area * dot(s.n, v) }; }).filter((s) => s.wt > 0);
    if (!pts.length) continue;
    const total = pts.reduce((a, s) => a + s.wt, 0);
    // only cars nearer the camera than this one (plus a margin) can hide it
    const blockers = cars.filter((o) => o !== car && dOf(o) < d + 3);
    let seen = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const s of pts) {
      const pr = project(cam, s.q);
      if (!inFrame(pr)) continue;
      const from = [s.q[0] + s.n[0] * 0.02, s.q[1] + s.n[1] * 0.02, s.q[2] + s.n[2] * 0.02];
      if (blockers.some((o) => hits(o, from, cam.p))) continue;
      seen += s.wt;
      x0 = Math.min(x0, pr.x); y0 = Math.min(y0, pr.y); x1 = Math.max(x1, pr.x); y1 = Math.max(y1, pr.y);
    }
    if (seen / total < vis || y1 - y0 < minpx) continue;
    boxes.push({ x: x0, y: y0, w: x1 - x0, h: y1 - y0, stall: car.stall, car, score: 0.9 });
  }
  return boxes;
}

/** The spaces a camera can read: wholly in its picture, and near enough that a car there is big enough. */
export function coverage(cam, { minpx = 20 } = {}) {
  const out = [];
  for (const s of stalls) {
    const poly = s.poly.map((q) => project(cam, [q.x, q.y, 0]));
    if (!poly.every(inFrame)) continue;
    const top = project(cam, [s.c.x, s.c.y, 1.45]), bottom = project(cam, [s.c.x, s.c.y, 0]);
    if (!top || !bottom || Math.abs(bottom.y - top.y) < minpx) continue;
    const area = Math.abs(poly.reduce((a, p, i) => { const q = poly[(i + 1) % 4]; return a + p.x * q.y - q.x * p.y; }, 0)) / 2;
    out.push({ id: s.id, poly, area, stall: s });
  }
  return out;
}

/** Camera spots: poles every 10 m around each lot area, aimed at the half-rows. */
export function candidateCameras(height, { fov = 90, minpx = 20, interior = false, maxAim = Infinity } = {}) {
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
    const a = areas.find((x) => x.key === key) || areas[areas.push({ key, x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }) - 1];
    a.x0 = Math.min(a.x0, ...xs); a.y0 = Math.min(a.y0, ...ys); a.x1 = Math.max(a.x1, ...xs); a.y1 = Math.max(a.y1, ...ys);
  }
  const spots = [];
  for (const a of areas) {
    const m = 2, X0 = a.x0 - m, Y0 = a.y0 - m, X1 = a.x1 + m, Y1 = a.y1 + m;
    for (let x = X0; x <= X1 + 0.1; x += 10) { spots.push({ x, y: Y0 }); spots.push({ x, y: Y1 }); }
    for (let y = Y0 + 10; y < Y1; y += 10) { spots.push({ x: X0, y }); spots.push({ x: X1, y }); }
  }
  if (interior) {
    // poles on the line between back-to-back rows (where lots put light poles), every 10 m
    const list = Object.values(rows).map((r) => ({ y: r.reduce((a, s) => a + s.c.y, 0) / r.length, x0: Math.min(...r.map((s) => s.c.x)), x1: Math.max(...r.map((s) => s.c.x)) }));
    for (const a of list) for (const b of list) {
      if (b.y <= a.y || b.y - a.y > 6.5 || Math.abs(a.x0 - b.x0) > 10) continue;
      for (let x = Math.max(a.x0, b.x0); x <= Math.min(a.x1, b.x1) + 0.1; x += 10) spots.push({ x, y: (a.y + b.y) / 2, interior: true });
    }
  }
  const out = [];
  for (const s of spots) for (const t of targets) {
    if (Math.hypot(t.x - s.x, t.y - s.y) < 8 || Math.hypot(t.x - s.x, t.y - s.y) > maxAim) continue;
    const cam = camera(s.x, s.y, t.x, t.y, height, fov);
    cam.interior = Boolean(s.interior);
    cam.cov = coverage(cam, { minpx });
    if (cam.cov.length) out.push(cam);
  }
  return out;
}

/**
 * Pick cameras one at a time: each new one adds the most spaces whose car it
 * sees clearly on a full day (97% taken). Returns the chosen cameras in order.
 */
/**
 * How much of a space's ground the camera sees with every other space taken
 * (the space itself empty): can it confirm this space is free on a packed day?
 */
export function emptyGroundSeen(cam, s, cars) {
  const ca = Math.cos(s.angle), sa = Math.sin(s.angle);
  const dCam = Math.hypot(s.c.x - cam.p[0], s.c.y - cam.p[1]);
  const near = cars.filter((o) => o.stall !== s.id && Math.hypot(o.cx - cam.p[0], o.cy - cam.p[1]) < dCam + 3);
  let seen = 0, n = 0;
  for (const lx of [-1.95, -1, 0, 1, 1.95]) for (const ly of [-0.7, 0, 0.7]) {
    const q = [s.c.x + lx * ca - ly * sa, s.c.y + lx * sa + ly * ca, 0.02];
    n += 1;
    if (!near.some((o) => hits(o, q, cam.p))) seen += 1;
  }
  return seen / n;
}

export function chooseCameras(candidates, max, { vis = 0.5, minpx = 20, seed = 7, days = 1, minGain = 1, onPick = null, objective = "cars" } = {}) {
  const rand = makeRand(seed);
  // a space is readable by a camera when, on every packed day tried, the car in it is detected
  // (objective "cars") or its empty ground would be seen past the other cars (objective "ground")
  const fulls = Array.from({ length: days }, () => scene(0.97, rand));
  const goodOf = new Map();
  if (objective === "ground") {
    const packed = stalls.map((s) => parkedCar(s, rand));
    for (const cam of candidates) goodOf.set(cam, new Set(cam.cov.filter((c) => emptyGroundSeen(cam, c.stall, packed) >= 0.6).map((c) => c.id)));
  }
  for (const cam of objective === "ground" ? [] : candidates) {
    const covered = new Set(cam.cov.map((c) => c.id));
    let good = null;
    for (const full of fulls) {
      const fullStalls = new Set(full.map((c) => c.stall));
      const seen = new Set(look(cam, full, { vis, minpx }).map((b) => b.stall).filter((id) => covered.has(id)));
      for (const id of covered) if (!fullStalls.has(id)) seen.add(id); // empty on this day: readable too
      good = good ? new Set([...good].filter((id) => seen.has(id))) : seen;
    }
    goodOf.set(cam, good);
  }
  const chosen = [], good = new Set();
  for (let n = 1; n <= max; n++) {
    let pick = null, gain = 0;
    for (const cam of candidates) {
      if (chosen.includes(cam)) continue;
      let g = 0; for (const id of goodOf.get(cam)) if (!good.has(id)) g += 1;
      if (g > gain) { gain = g; pick = cam; }
    }
    if (!pick || gain < minGain) break;
    chosen.push(pick); for (const id of goodOf.get(pick)) good.add(id);
    onPick?.(pick, gain, good.size);
  }
  return chosen;
}

export function norm(v) { const l = Math.hypot(...v); return v.map((x) => x / l); }
export function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
export function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
