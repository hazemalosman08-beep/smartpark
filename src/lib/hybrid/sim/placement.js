// Where to put cameras. Greedy: each new camera adds the most
//   sum over spaces of P(at least one camera can read it)
// per unit of cost (so a camera on an existing light pole or roof is worth
// taking when it does nearly as well as a new pole). Readability per pair is
// the ray-cast-calibrated value at 90% full (sensors.occlusionAt).
import { carPixels, DEFAULT_PTZ } from "../ptzScheduler.js";
import { occlusionAt } from "./sensors.js";
import { mountSpots } from "./lotGen.js";

function expectedVis(cam, s, { minCarPx, maxZoom, fixed }) {
  const d = Math.hypot(s.x - cam.x, s.y - cam.y);
  if (d < 2) return 0;
  const px = carPixels(cam, d, 1) * (fixed ? 1 : maxZoom);
  if (px < minCarPx) return 0;
  if (fixed) {
    const b = (Math.atan2(s.y - cam.y, s.x - cam.x) * 180) / Math.PI;
    if (Math.abs(((b - cam.aim + 540) % 360) - 180) > cam.hfov1 / 2) return 0;
  }
  const elev = (Math.atan2(cam.h, d) * 180) / Math.PI;
  let ang = Math.abs(((Math.atan2(cam.y - s.y, cam.x - s.x) - s.angle) * 180) / Math.PI) % 180; if (ang > 90) ang = 180 - ang;
  return occlusionAt(elev, ang).both;
}

/**
 * opts: { count (max cameras), kind: "ptz" | "fixed", mounts: ["light","roof","new"],
 *         height (new poles), res, hfov1, maxZoom, minCarPx, costOf(spot) -> relative cost,
 *         target (stop when this share of spaces is readable), perPole (fixed: cameras per pole) }
 * Returns [{ id, x, y, h, aim?, mount }].
 */
export function placeCameras(lot, opts) {
  const o = { kind: "ptz", mounts: ["light", "roof", "new"], height: 20, res: { w: 3840, h: 2160 }, hfov1: 60, maxZoom: 30, minCarPx: 30, perPole: 4, target: 1, ...Object.fromEntries(Object.entries(opts).filter(([, v]) => v !== undefined)) };
  if (typeof o.costOf !== "function") o.costOf = () => 1;
  let spots = mountSpots(lot, { newPoleHeights: [o.height] }).filter((m) => (m.kind === "light" && o.mounts.includes("light")) || (m.kind === "roof" && o.mounts.includes("roof")) || (m.newPole && o.mounts.includes("new")));
  // big lots: thin the candidate list to keep planning quick
  const maxSpots = 260;
  if (spots.length > maxSpots) { const step = spots.length / maxSpots; spots = spots.filter((_, i) => Math.floor(i % step) === 0); }
  const cands = [];
  for (const m of spots) {
    const base = { x: m.x, y: m.y, h: m.h, res: o.res, hfov1: o.hfov1, mount: m.kind, newPole: m.newPole };
    if (o.kind === "fixed") for (let aim = -180; aim < 180; aim += 30) cands.push({ ...base, aim });
    else cands.push(base);
  }
  const n = lot.spaces.length;
  const miss = new Float64Array(n).fill(1); // P(no chosen camera reads it)
  const chosen = [];
  const perPole = new Map();
  const key = (c) => `${c.x.toFixed(1)},${c.y.toFixed(1)},${c.h}`;
  // sparse visibility lists per candidate (computed once)
  const lists = cands.map((c) => {
    const out = [];
    for (let i = 0; i < n; i += 1) { const v = expectedVis(c, lot.spaces[i], { minCarPx: o.minCarPx, maxZoom: o.maxZoom, fixed: o.kind === "fixed" }); if (v > 0.02) out.push(i, v); }
    return out;
  });
  while (chosen.length < o.count) {
    let best = -1, bestScore = 0, bestGain = 0;
    for (let k = 0; k < cands.length; k += 1) {
      const c = cands[k];
      if (c.used) continue;
      const pk = key(c);
      if (o.kind === "fixed" && (perPole.get(pk) || 0) >= o.perPole) continue;
      const L = lists[k];
      let gain = 0;
      for (let t = 0; t < L.length; t += 2) gain += miss[L[t]] * L[t + 1];
      // a camera on a pole we already pay for costs less than a new mount
      const cost = perPole.has(pk) ? 0.35 : o.costOf(c);
      const score = gain / cost;
      if (score > bestScore) { best = k; bestScore = score; bestGain = gain; }
    }
    if (best < 0 || bestGain < 0.5) break;
    const c = cands[best];
    c.used = true;
    const L = lists[best];
    for (let t = 0; t < L.length; t += 2) miss[L[t]] *= 1 - L[t + 1];
    perPole.set(key(c), (perPole.get(key(c)) || 0) + 1);
    chosen.push({ id: `${o.kind === "fixed" ? "F" : "P"}${chosen.length + 1}`, x: c.x, y: c.y, h: c.h, aim: c.aim, res: c.res, hfov1: c.hfov1, mount: c.mount, newPole: c.newPole, ...(o.kind === "ptz" ? { maxZoom: o.maxZoom, minCarPx: o.minCarPx } : {}) });
    let covered = 0;
    for (let i = 0; i < n; i += 1) covered += 1 - miss[i];
    if (covered / n >= o.target) break;
  }
  let covered = 0;
  for (let i = 0; i < n; i += 1) covered += 1 - miss[i];
  return { cameras: chosen, expectedReadable: covered / n, poles: new Set(chosen.map(key)).size };
}

export { DEFAULT_PTZ };
