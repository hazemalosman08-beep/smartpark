// Reading a lot from an angled camera linked to the lot plan.
//
// The camera only finds cars; the spaces come from the plan. Three problems
// with a busy lot seen from a pole or a roof, and what this file does about them:
//
// 1. A car behind another shows only its roof. The bottom of its box is then
//    the roof of the car in front, so matching by the box's bottom puts it in
//    the wrong space (or none). Here every space knows where a typical parked
//    car's whole outline shows in the picture (from the camera's position,
//    worked out from its link to the plan), and a box is matched by its top
//    edge and its centre, which stay visible.
// 2. A car hidden completely makes its space look empty. Here a space only
//    counts as free when the camera sees its empty ground; ground hidden behind
//    a car the camera found is "not seen", never free.
// 3. Cars are easy to see while they drive down the aisle and hard once parked
//    between others. The ledger remembers each car that parked (and each that
//    left), so a space stays taken while its car is hidden.
import { fitHomography } from "./siteLink.js";
import { applyHomography, invertHomography } from "./geometry.js";

export const TYPICAL_CAR = { length: 4.7, width: 1.85, height: 1.6 };
const TALL_CAR = { length: 4.8, width: 1.95, height: 1.75 }; // what may stand in front, hiding the ground

/**
 * The camera's position and lens from 4+ points matched between the ground
 * (metres, on the plan) and the picture (any units with square pixels, e.g.
 * pixels). pairs: [{ ground:{x,y}, image:{x,y} }]; size: the picture's
 * { width, height } in the same units (its centre is taken as the lens centre).
 * Returns { project([x,y,z]) -> {x,y}|null, toGround({x,y}) -> {x,y}, centre:[x,y,z], focal } or null.
 */
export function cameraFromGround(pairs, { width, height }) {
  const H = fitHomography(pairs.map((p) => ({ from: p.ground, to: p.image }))); // ground -> image
  if (!H) return null;
  const cx = width / 2, cy = height / 2;
  const h = (r, c) => H[r * 3 + c];
  // Columns of K^-1 H, without the 1/f: g1, g2 (x and y parts) and the 3rd row.
  const g1 = [h(0, 0) - cx * h(2, 0), h(1, 0) - cy * h(2, 0)], g2 = [h(0, 1) - cx * h(2, 1), h(1, 1) - cy * h(2, 1)];
  const z1 = h(2, 0), z2 = h(2, 1);
  // The ground's x and y directions are perpendicular and equally long once the
  // lens is undone: two equations for f^2; use the better-conditioned one(s).
  const est = [];
  const d1 = z1 * z2, d2 = z1 * z1 - z2 * z2;
  if (Math.abs(d1) > 1e-12) est.push({ f2: -(g1[0] * g2[0] + g1[1] * g2[1]) / d1, w: Math.abs(d1) });
  if (Math.abs(d2) > 1e-12) est.push({ f2: -((g1[0] ** 2 + g1[1] ** 2) - (g2[0] ** 2 + g2[1] ** 2)) / d2, w: Math.abs(d2) });
  const good = est.filter((e) => e.f2 > 0);
  if (!good.length) return null;
  const f = Math.sqrt(good.reduce((a, e) => a + e.f2 * e.w, 0) / good.reduce((a, e) => a + e.w, 0));
  const col = (c) => [(h(0, c) - cx * h(2, c)) / f, (h(1, c) - cy * h(2, c)) / f, h(2, c)];
  const a1 = col(0), a2 = col(1), a3 = col(2);
  let lam = 2 / (len(a1) + len(a2));
  // the clicked ground points are in front of the camera (not the plan's
  // origin, which can be behind a camera looking away from it)
  const g0 = pairs[0].ground;
  if ((h(2, 0) * g0.x + h(2, 1) * g0.y + h(2, 2)) * lam < 0) lam = -lam;
  let r1 = scale(a1, lam), r2 = scale(a2, lam);
  // make the two directions exactly perpendicular
  r1 = norm(r1); r2 = norm(sub(r2, scale(r1, dot(r1, r2))));
  const r3 = cross(r1, r2);
  const t = scale(a3, lam);
  // Camera centre on the plan: C = -R^T t. "Up" is the side the camera is on.
  const C = [-(r1[0] * t[0] + r1[1] * t[1] + r1[2] * t[2]), -(r2[0] * t[0] + r2[1] * t[1] + r2[2] * t[2]), -(r3[0] * t[0] + r3[1] * t[1] + r3[2] * t[2])];
  const up = C[2] >= 0 ? 1 : -1;
  const project = ([x, y, z]) => {
    const zz = z * up;
    const X = r1[0] * x + r2[0] * y + r3[0] * zz + t[0];
    const Y = r1[1] * x + r2[1] * y + r3[1] * zz + t[1];
    const Z = r1[2] * x + r2[2] * y + r3[2] * zz + t[2];
    if (Z < 0.3) return null;
    return { x: cx + (f * X) / Z, y: cy + (f * Y) / Z };
  };
  const Hinv = invertHomography(H);
  return { project, toGround: (p) => applyHomography(Hinv, p), centre: [C[0], C[1], Math.abs(C[2])], focal: f };
}

/** Corners of a car standing in a space (centre {x,y}, angle along its length), on the plan in metres. */
function corners(s, car, z0 = 0) {
  const ca = Math.cos(s.angle), sa = Math.sin(s.angle), hl = car.length / 2, hw = car.width / 2, out = [];
  for (const lx of [-hl, hl]) for (const ly of [-hw, hw]) for (const z of [z0, car.height]) out.push([s.center.x + lx * ca - ly * sa, s.center.y + lx * sa + ly * ca, z]);
  return out;
}

/**
 * Where a typical car parked in each space shows in the picture.
 * stalls: [{ id, center:{x,y}, angle }] in plan metres. Spaces not wholly in
 * front of the camera are left out.
 */
export function stallOutlines(cam, stalls, car = TYPICAL_CAR) {
  const out = [];
  for (const s of stalls) {
    const pts = corners(s, car).map(cam.project);
    if (pts.some((p) => !p)) continue;
    const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
    const box = { x: Math.min(...xs), y: Math.min(...ys), w: Math.max(...xs) - Math.min(...xs), h: Math.max(...ys) - Math.min(...ys) };
    out.push({ id: s.id, box, area: box.w * box.h, center: s.center, angle: s.angle });
  }
  return out;
}

/**
 * Detected boxes -> spaces, by where a parked car's outline would be. A partly
 * hidden car keeps its top edge and centre, so those decide; a box reaching
 * well below the outline's bottom is a car in front, not this one.
 * Returns Map(stallId -> { vehicle, score }) like assignVehiclesToStalls.
 */
export function matchByOutline(outlines, boxes, { maxCost = 0.6 } = {}) {
  const pairs = [];
  for (const o of outlines) {
    const e = o.box;
    for (const b of boxes) {
      const dx = Math.abs(b.x + b.w / 2 - (e.x + e.w / 2)) / e.w;
      const dTop = Math.abs(b.y - e.y) / e.h;
      const below = Math.max(0, b.y + b.h - (e.y + e.h)) / e.h;
      const cost = dx + dTop + 2 * below;
      if (cost < maxCost) pairs.push({ o, b, cost });
    }
  }
  pairs.sort((a, b) => a.cost - b.cost);
  const used = new Set(), out = new Map();
  for (const p of pairs) {
    if (out.has(p.o.id) || used.has(p.b)) continue;
    used.add(p.b);
    out.set(p.o.id, { vehicle: p.b, score: Math.round((1 - p.cost / maxCost) * 100) / 100 });
  }
  return out;
}

/**
 * How much of a space's ground the camera sees, 0..1: past the cars it found
 * (blockers: spaces with a car, { center, angle }) and, when looksEmpty is
 * given, only where the picture there looks like bare pavement
 * (looksEmpty([x, y, z]) on the plan -> true/false). Without the picture check
 * a car nobody found could still be standing on the "seen" ground.
 */
export function groundSeen(cam, stall, blockers, { car = TYPICAL_CAR, looksEmpty = null } = {}) {
  const ca = Math.cos(stall.angle), sa = Math.sin(stall.angle);
  const others = blockers.filter((b) => Math.hypot(b.center.x - stall.center.x, b.center.y - stall.center.y) > 0.5
    && Math.hypot(b.center.x - stall.center.x, b.center.y - stall.center.y) < Math.hypot(cam.centre[0] - stall.center.x, cam.centre[1] - stall.center.y) + 3);
  let seen = 0, n = 0;
  const hl = car.length / 2 - 0.4, hw = car.width / 2 - 0.25;
  for (const lx of [-hl, -hl / 2, 0, hl / 2, hl]) for (const ly of [-hw, 0, hw]) {
    const q = [stall.center.x + lx * ca - ly * sa, stall.center.y + lx * sa + ly * ca, 0.02];
    n += 1;
    if (!others.some((b) => segmentHitsCar(b, TALL_CAR, q, cam.centre)) && (!looksEmpty || looksEmpty(q))) seen += 1;
  }
  return seen / n;
}

function segmentHitsCar(s, car, a, b) {
  const ca = Math.cos(-s.angle), sa = Math.sin(-s.angle);
  const loc = (q) => [(q[0] - s.center.x) * ca - (q[1] - s.center.y) * sa, (q[0] - s.center.x) * sa + (q[1] - s.center.y) * ca, q[2]];
  const A = loc(a), B = loc(b), d = [B[0] - A[0], B[1] - A[1], B[2] - A[2]];
  const lo = [-car.length / 2, -car.width / 2, 0], hi = [car.length / 2, car.width / 2, car.height];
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
 * One camera's look at its spaces: "taken" (a car matched to it), "free" (its
 * empty ground seen) or "unseen". Returns Map(stallId -> { verdict, weight }),
 * weight = how big the space shows (a closer, steeper view counts for more).
 */
export function readSpaces(cam, outlines, boxes, { seenAt = 0.6, looksEmpty = null } = {}) {
  const hit = matchByOutline(outlines, boxes);
  const blockers = outlines.filter((o) => hit.has(o.id));
  const out = new Map();
  for (const o of outlines) {
    const verdict = hit.has(o.id) ? "taken" : groundSeen(cam, o, blockers, { looksEmpty }) >= seenAt ? "free" : "unseen";
    out.set(o.id, { verdict, weight: o.area });
  }
  return { verdicts: out, hit };
}

/** Several cameras: per space, the biggest view that saw something decides. */
export function combineReads(reads) {
  const out = new Map();
  for (const r of reads) for (const [id, v] of r) {
    if (v.verdict === "unseen") { if (!out.has(id)) out.set(id, v); continue; }
    const prev = out.get(id);
    if (!prev || prev.verdict === "unseen" || v.weight > prev.weight) out.set(id, v);
  }
  return out;
}

/**
 * Everything for one camera linked to the plan by its ground rectangle (the
 * calibration's 4 ground corners): its position and lens, each space's
 * expected car outline, and aisle points for the pavement check. Picture
 * points here are camera % with x stretched by the aspect (square units).
 * Returns null for a camera without a measured ground rectangle.
 */
export function planCameraFor(calibration, lot) {
  const quad = calibration?.ground?.quad;
  if (!lot?.rectified || quad?.length !== 4) return null;
  const aspect = calibration.aspect || 16 / 9;
  const mpu = lot.metersPerUnit || 1;
  const Wm = lot.width * mpu, Lm = lot.height * mpu;
  const ground = [{ x: 0, y: 0 }, { x: Wm, y: 0 }, { x: Wm, y: Lm }, { x: 0, y: Lm }];
  const cam = cameraFromGround(quad.map((q, i) => ({ ground: ground[i], image: { x: q.x * aspect, y: q.y } })), { width: 100 * aspect, height: 100 });
  if (!cam) return null;
  const geoms = lot.stalls.map((s) => ({ id: s.id, center: { x: s.centroid.x * mpu, y: s.centroid.y * mpu }, angle: s.heading }));
  const aisle = [];
  for (const l of lot.lanes || []) {
    for (let i = 1; i < l.points.length; i++) {
      const a = l.points[i - 1], b = l.points[i], L = Math.hypot(b.x - a.x, b.y - a.y) * mpu;
      for (let d = 0; d <= L; d += 2) aisle.push({ x: (a.x + ((b.x - a.x) * d) / (L || 1)) * mpu, y: (a.y + ((b.y - a.y) * d) / (L || 1)) * mpu });
    }
  }
  return {
    cam,
    geoms,
    outlines: stallOutlines(cam, geoms),
    aisle,
    toSquare: (b) => ({ x: b.x * aspect, y: b.y, w: b.w * aspect, h: b.h }),
    toPixel: (pixels) => (q) => ({ x: (q.x / aspect / 100) * pixels.width, y: (q.y / 100) * pixels.height }),
  };
}

/**
 * The pavement check: does the picture at a ground point show bare pavement?
 * It learns this lot's pavement from points in the aisles (where cars drive
 * but do not park), skipping any under a car's box, and compares a small patch
 * around each point with it: colour and brightness close to the aisles', and
 * no more texture than pavement has (a car adds windows, edges and shadows).
 *
 * pixels: { data (RGBA), width, height }; toPixel({x,y}) -> pixel position of a
 * picture point; project: the camera's plan -> picture; aisle: plan points
 * [{x,y}] in the aisles; cars: boxes in picture units, to skip.
 * Returns looksEmpty([x,y,z]) -> boolean, or null when there is too little
 * pavement in view to learn from.
 */
export function pavementCheck(pixels, { project, toPixel, aisle, cars = [] }) {
  const patch = (q) => {
    const p = q && toPixel(q);
    if (!p) return null;
    const cx = Math.round(p.x), cy = Math.round(p.y), r = 2;
    if (cx - r < 0 || cy - r < 0 || cx + r >= pixels.width || cy + r >= pixels.height) return null;
    let n = 0, sr = 0, sg = 0, sb = 0, sl = 0, sl2 = 0;
    for (let y = cy - r; y <= cy + r; y++) for (let x = cx - r; x <= cx + r; x++) {
      const i = (y * pixels.width + x) * 4, R = pixels.data[i], G = pixels.data[i + 1], B = pixels.data[i + 2];
      const L = 0.299 * R + 0.587 * G + 0.114 * B;
      n += 1; sr += R; sg += G; sb += B; sl += L; sl2 += L * L;
    }
    const l = sl / n;
    return { r: sr / n, g: sg / n, b: sb / n, l, tex: Math.sqrt(Math.max(0, sl2 / n - l * l)) };
  };
  const inCar = (q) => cars.some((b) => q.x >= b.x && q.x <= b.x + b.w && q.y >= b.y && q.y <= b.y + b.h);
  const ref = [];
  for (const g of aisle) {
    const q = project([g.x, g.y, 0]);
    if (!q || inCar(q)) continue;
    const s = patch(q);
    if (s) ref.push(s);
  }
  if (ref.length < 8) return null;
  const med = (k) => { const v = ref.map((s) => s[k]).sort((a, b) => a - b); return v[v.length >> 1]; };
  const m = { r: med("r"), g: med("g"), b: med("b"), l: med("l"), tex: med("tex") };
  const spread = (() => { const v = ref.map((s) => Math.hypot(s.r - m.r, s.g - m.g, s.b - m.b)).sort((a, b) => a - b); return v[Math.floor(v.length * 0.8)]; })();
  const texSpread = (() => { const v = ref.map((s) => s.tex).sort((a, b) => a - b); return v[Math.floor(v.length * 0.9)]; })();
  const colourTol = Math.max(14, spread * 1.5), texTol = Math.max(6, texSpread * 1.5);
  return (g) => {
    const s = patch(project(g));
    if (!s) return false;
    return Math.hypot(s.r - m.r, s.g - m.g, s.b - m.b) <= colourTol && s.tex <= texTol;
  };
}

/**
 * The ledger: what is known about each space over time.
 *  - a car seen in a space, or seen parking there: taken, and it stays taken
 *    while hidden, until it is seen leaving or the space's empty ground is seen;
 *  - empty ground seen, or a car seen leaving: free; free stays known only
 *    for freeMemoryMs without a fresh look (a car could arrive unseen);
 *  - a car lost from sight near some spaces: those free spaces become unknown;
 *  - never seen: unknown. The app never sends a driver to an unknown space.
 */
/** Ids of the spaces whose centre is within r metres of space id's (geoms from planCameraFor). */
export function neighbours(geoms, id, r = 3.5) {
  const g = geoms.find((x) => x.id === id);
  if (!g) return [];
  return geoms.filter((x) => x.id !== id && Math.hypot(x.center.x - g.center.x, x.center.y - g.center.y) < r).map((x) => x.id);
}

export function createLedger({ freeMemoryMs = 15 * 60 * 1000, freeAfterSeen = 2 } = {}) {
  const state = new Map(); // id -> { status, since, checked, freeLooks }
  const set = (id, status, now) => {
    const prev = state.get(id);
    state.set(id, { status, since: prev?.status === status ? prev.since : now, checked: now, freeLooks: 0 });
  };
  return {
    /** verdicts: Map(id -> { verdict: taken|free|unseen }) from combineReads. */
    observe(verdicts, now) {
      for (const [id, v] of verdicts) {
        const prev = state.get(id);
        if (v.verdict === "taken") set(id, "occupied", now);
        else if (v.verdict === "free") {
          // A taken space needs its empty ground seen twice in a row before it is free again.
          const looks = (prev?.status === "occupied" ? prev.freeLooks : freeAfterSeen) + 1;
          if (looks >= freeAfterSeen || !prev) set(id, "free", now);
          else state.set(id, { ...prev, freeLooks: looks });
        } else if (prev?.status === "occupied") state.set(id, { ...prev, freeLooks: 0 });
        // free only while its empty ground is still seen: ground that went out of
        // sight may have a car on it now that the camera put in the wrong space
        else if (prev?.status === "free") set(id, "unknown", now);
      }
    },
    // A car seen parking: its space is taken. The camera can put it one space
    // off, so the spaces right next to it (near) can no longer be promised free.
    parked(id, now, near = []) {
      set(id, "occupied", now);
      for (const n of near) if (n !== id && state.get(n)?.status !== "occupied") set(n, "unknown", now);
    },
    // A car seen leaving: the space may be the wrong one, so it is not shown
    // free until its empty ground is seen.
    left(id, now) { set(id, "unknown", now); },
    lostNear(ids, now) { for (const id of ids) if (state.get(id)?.status !== "occupied") set(id, "unknown", now); },
    statuses(ids, now) {
      const out = new Map();
      for (const id of ids) {
        const s = state.get(id);
        let status = s?.status || "unknown";
        if (status === "free" && now - s.checked > freeMemoryMs) status = "unknown";
        out.set(id, { status, since: s?.since ?? now });
      }
      return out;
    },
    reset() { state.clear(); },
  };
}

function len(v) { return Math.hypot(...v); }
function norm(v) { const l = len(v) || 1; return v.map((x) => x / l); }
function scale(v, k) { return v.map((x) => x * k); }
function sub(a, b) { return a.map((x, i) => x - b[i]); }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
