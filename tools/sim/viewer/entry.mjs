// The browser viewer's bundle: SmartPark's own lot plan and camera-reading
// code, the simulated day, and the best camera layouts (tools/sim/mcm-search.mjs).
import { W, H, lot, mpu, stalls, project, look, camera } from "../simCore.mjs";
import { runDay, linkCameras } from "../simDay.mjs";
import best20 from "../mcm-best-20.json";
import best15 from "../mcm-best-15.json";
import best12 from "../mcm-best-12.json";

export const layouts = { "20 m": best20, "15 m": best15, "12 m": best12 };
export const footprints = lot.footprints.map((f) => f.points.map((q) => ({ x: q.x * mpu, y: q.y * mpu })));
export const lanes = lot.lanes.map((l) => ({ points: l.points.map((q) => ({ x: q.x * mpu, y: q.y * mpu })), width: (l.width || 0) * mpu }));
export const spaces = stalls.map((s) => ({ id: s.id, label: s.label, poly: s.poly, c: s.c }));
export { W, H, runDay, linkCameras, project, look, camera };

// The buildings as 3D blocks, for camera pictures (so you can tell where a
// camera looks). Heights are not in the plan: about 9 m for the mosque, 6 m
// for the others.
const NAMES = { "building-mosque": "Mosque", "building-west": "West building", "building-north": "North building" };
export const buildings = lot.footprints.map((f) => ({ name: NAMES[f.id] || "Building", h: f.id === "building-mosque" ? 9 : 6, points: f.points.map((q) => ({ x: q.x * mpu, y: q.y * mpu })) }));
/** Each building's walls and roof as seen by `cam`: [{ pts: image points, d: distance, roof, name }], plus its label point. */
export function buildingFaces(cam) {
  const out = [];
  for (const b of buildings) {
    const P = b.points;
    for (let i = 0; i < P.length; i++) {
      const a = P[i], c = P[(i + 1) % P.length];
      const q = [[a.x, a.y, 0], [c.x, c.y, 0], [c.x, c.y, b.h], [a.x, a.y, b.h]].map((p) => project(cam, p));
      if (q.some((p) => !p)) continue;
      out.push({ pts: q, d: Math.hypot((a.x + c.x) / 2 - cam.p[0], (a.y + c.y) / 2 - cam.p[1]), roof: false, name: b.name });
    }
    const roof = P.map((p) => project(cam, [p.x, p.y, b.h]));
    const cx = P.reduce((s, p) => s + p.x, 0) / P.length, cy = P.reduce((s, p) => s + p.y, 0) / P.length;
    if (!roof.some((p) => !p)) out.push({ pts: roof, d: Math.hypot(cx - cam.p[0], cy - cam.p[1]) - 0.01, roof: true, name: b.name, label: project(cam, [cx, cy, b.h]) });
  }
  return out;
}
