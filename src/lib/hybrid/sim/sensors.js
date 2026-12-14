// Sensor error models for the hybrid simulation. Nothing here is perfect:
// cameras miss spaces hidden by cars (worse behind SUVs and trucks), trees,
// misread some they do see, see colours wrong at night; gates miss cars;
// phones' GPS is metres off. Every rate is a parameter.
import { OCCLUSION } from "./occlusion.js";
import { carPixels } from "../ptzScheduler.js";

// Vehicle mix (as in tools/sim/simCore.mjs) with how much more a tall one hides.
export const TYPES = [
  { kind: "sedan", p: 0.45, size: [4.7, 1.85, 1.45], hides: 0.8 },
  { kind: "suv", p: 0.4, size: [4.8, 1.95, 1.75], hides: 1.1 },
  { kind: "truck", p: 0.15, size: [5.6, 2.05, 1.95], hides: 1.35 },
];
// Colour bins (appearance.js): 12 hues, then black 12, dark grey 13, light grey/silver 14, white 15.
export const COLORS = [
  { bin: 15, p: 0.25 }, { bin: 12, p: 0.22 }, { bin: 13, p: 0.18 }, { bin: 14, p: 0.12 },
  { bin: 0, p: 0.09 }, { bin: 8, p: 0.09 }, { bin: -1, p: 0.05 }, // -1: any other hue
];

export const WEATHER = {
  clear: { detect: 0.99, vis: 1, colorNoise: 0.15, sizeNoise: 1, gate: 0.995 },
  rain: { detect: 0.97, vis: 0.93, colorNoise: 0.25, sizeNoise: 1.2, gate: 0.985 },
  snow: { detect: 0.94, vis: 0.85, colorNoise: 0.3, sizeNoise: 1.4, gate: 0.97 },
  night: { detect: 0.965, vis: 0.95, colorNoise: 0.6, sizeNoise: 1.5, gate: 0.98 }, // lit lot; colours wash out
};

export function makeRand(seed = 1) {
  let a = seed >>> 0 || 1;
  const r = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.normal = () => { let u = 0; while (!u) u = r(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r()); };
  return r;
}

export function pickWeighted(list, rand) { let x = rand(); for (const it of list) { if ((x -= it.p) <= 0) return it; } return list[list.length - 1]; }

export const DETAIL_DIM = 8;
/**
 * A car's true look. lookalikeShare: share that are the very same white sedan
 * model (only `detail` - dents, stickers, racks - can tell them apart).
 */
export function makeAppearance(rand, { lookalikeShare = 0 } = {}) {
  const detail = Array.from({ length: DETAIL_DIM }, () => rand.normal());
  if (rand() < lookalikeShare) return { type: TYPES[0], bin: 15, size: TYPES[0].size.slice(), detail, lookalike: true };
  const type = pickWeighted(TYPES, rand);
  const c = pickWeighted(COLORS, rand);
  const bin = c.bin >= 0 ? c.bin : Math.floor(rand() * 12);
  return { type, bin, size: type.size.map((v) => v * (1 + rand.normal() * 0.03)), detail };
}

/**
 * What a camera's fingerprint of this car looks like (noisy).
 * reid: "learned" adds a re-ID embedding with noise `reidNoise` (x1.3 at
 * night); "colour-size" is what the app computes today (no embedding).
 */
export function observeFingerprint(app, rand, w = WEATHER.clear, { reid = "learned", reidNoise = 0.5 } = {}) {
  const color = new Array(16).fill(0);
  const n = w.colorNoise;
  color[app.bin] += 1 - n;
  // noise: neighbouring shades (white<->silver, black<->dark grey, nearby hues) and greys at night
  const near = app.bin >= 12 ? [Math.max(12, app.bin - 1), Math.min(15, app.bin + 1)] : [(app.bin + 1) % 12, (app.bin + 11) % 12, 13, 14];
  for (const b of near) color[b] += (n * 0.8 * (0.5 + rand())) / near.length;
  for (let i = 0; i < 16; i += 1) color[i] += (n * 0.2 * rand()) / 16;
  const s = color.reduce((a, b) => a + b, 0);
  const sigma = [0.25, 0.12, 0.1].map((x) => x * w.sizeNoise);
  const sd = reidNoise * (w.colorNoise > 0.5 ? 1.3 : 1) * (w.sizeNoise > 1.3 ? 1.2 : 1);
  const detail = reid === "learned" && app.detail ? app.detail.map((v) => v + rand.normal() * sd) : null;
  return { color: color.map((v) => v / s), size: app.size.map((v, i) => v + rand.normal() * sigma[i]), shape: null, detail };
}

function bin(bins, v) { for (let i = 0; i < bins.length - 1; i += 1) if (v >= bins[i] && v < bins[i + 1]) return i; return bins.length - 2; }
/** Ray-cast-calibrated P(readable at 90% full): { both, car }. */
export function occlusionAt(elevDeg, angleDeg) {
  const k = `${bin(OCCLUSION.elevationBins, elevDeg)}|${bin(OCCLUSION.angleBins, angleDeg)}`;
  const t = OCCLUSION.table[k];
  if (t) return { both: t.both, car: t.car };
  return elevDeg < 5 ? { both: 0.01, car: 0.03 } : { both: 0.95, car: 0.98 };
}

/**
 * Which spaces a camera can read right now. Occlusion is not a coin toss per
 * look: each (camera, space) has its own "blockers" (the 1-2 nearest spaces
 * toward the camera) and a fixed draw per blocker, so a space hidden behind a
 * parked truck stays hidden until the truck leaves. Calibrated so that at 90%
 * full the share readable matches the ray-cast table.
 */
export function createVisibility(lot, rand, { treeShare = 0, weather = WEATHER.clear } = {}) {
  const sp = lot.spaces;
  const grid = new Map();
  const cell = 8;
  const gk = (x, y) => `${Math.floor(x / cell)},${Math.floor(y / cell)}`;
  sp.forEach((s, i) => { const k = gk(s.x, s.y); if (!grid.has(k)) grid.set(k, []); grid.get(k).push(i); });
  const cache = new Map();
  function pair(cam, i) {
    const key = `${cam.id}|${i}`;
    let r = cache.get(key);
    if (r) return r;
    const s = sp[i];
    const dx = cam.x - s.x, dy = cam.y - s.y, d = Math.hypot(dx, dy);
    const elev = (Math.atan2(cam.h, d) * 180) / Math.PI;
    let ang = Math.abs(((Math.atan2(dy, dx) - s.angle) * 180) / Math.PI) % 180; if (ang > 90) ang = 180 - ang;
    const q = occlusionAt(elev, ang);
    // blockers: nearest spaces lying toward the camera
    const ux = dx / (d || 1), uy = dy / (d || 1);
    const cand = [];
    const cx = Math.floor(s.x / cell), cy = Math.floor(s.y / cell);
    for (let a = -1; a <= 1; a += 1) for (let b = -1; b <= 1; b += 1) for (const j of grid.get(`${cx + a},${cy + b}`) || []) {
      if (j === i) continue;
      const ox = sp[j].x - s.x, oy = sp[j].y - s.y, od = Math.hypot(ox, oy);
      if (od > 7.5) continue;
      const cos = (ox * ux + oy * uy) / od;
      if (cos > 0.5) cand.push({ j, od });
    }
    cand.sort((a, b) => a.od - b.od);
    const blockers = cand.slice(0, 2).map((c) => ({ j: c.j, u: rand(), uc: rand() }));
    const kb = Math.max(1, blockers.length);
    const solve = (q90) => {
      const floor = 0.1 ** kb; // all blockers empty at 90% full
      const beta = Math.min(1, (1 - q90 ** (1 / kb)) / 0.9);
      const stat = q90 < floor ? q90 / floor : 1; // hidden even with blockers gone
      return { beta, stat };
    };
    const both = solve(Math.min(0.999, q.both / weather.vis)), car = solve(Math.min(0.999, q.car));
    const tree = treeShare > 0 && rand() < treeShare * Math.min(1, d / 60);
    r = { elev, ang, q, blockers: blockers.length ? blockers : [], both, car, staticBoth: !tree && rand() < both.stat * weather.vis, staticCar: !tree && rand() < car.stat };
    cache.set(key, r);
    return r;
  }
  /**
   * Can `cam` read space i now? occ(j) -> the car in space j or null.
   * Returns "free" / "car" / null (not readable).
   */
  function read(cam, i, occ) {
    const r = pair(cam, i);
    const mine = occ(i);
    if (mine) {
      if (!r.staticCar) return null;
      for (const b of r.blockers) { const o = occ(b.j); if (o && b.uc < r.car.beta * o.app.type.hides) return null; }
      return "car";
    }
    if (!r.staticBoth) return null;
    for (const b of r.blockers) { const o = occ(b.j); if (o && b.u < r.both.beta * o.app.type.hides) return null; }
    return "free";
  }
  /** Expected readability (for planning views): the 90%-full ray-cast value. */
  const expected = (cam, i) => { const r = pair(cam, i); return r.staticBoth ? r.q.both : 0; };
  return { read, expected, pair };
}

/** Can a fixed camera (no zoom) resolve a car in space s? */
export function fixedResolves(cam, s, minCarPx) {
  const d = Math.hypot(s.x - cam.x, s.y - cam.y);
  if (carPixels(cam, d, 1) < minCarPx) return false;
  const bearing = (Math.atan2(s.y - cam.y, s.x - cam.x) * 180) / Math.PI;
  const off = Math.abs(((bearing - cam.aim + 540) % 360) - 180);
  return off <= cam.hfov1 / 2;
}
