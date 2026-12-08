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
