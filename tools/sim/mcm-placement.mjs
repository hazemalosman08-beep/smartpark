// Best camera spots for the Muslim Community Mosque lot (simulated): tries
// poles around the lot edges and on the line between back-to-back rows, at
// 6, 9 and 12 m, aimed at any half-row, and picks cameras one at a time by how
// many more spaces they make readable on a packed day (the car in the space
// detected on 2 different packed days). Writes the layout for mcm-timeline.
//   node tools/sim/mcm-placement.mjs [--max 10] [--heights 6,9,12] [--no-interior] [--out tools/sim/mcm-layout.json]
import { writeFileSync } from "node:fs";
import { candidateCameras, chooseCameras, stalls } from "./simCore.mjs";

const argv = process.argv, get = (k, d) => { const i = argv.indexOf(`--${k}`); return i > 0 ? argv[i + 1] : d; };
const MAX = Number(get("max", 10)), HEIGHTS = get("heights", "6,9,12").split(",").map(Number), INTERIOR = !argv.includes("--no-interior");
const OUT = get("out", "tools/sim/mcm-layout.json");
const candidates = HEIGHTS.flatMap((h) => candidateCameras(h, { interior: INTERIOR, maxAim: 70 }));
console.log(`${candidates.length} camera options (${INTERIOR ? "edge and between-row poles" : "edge poles"}, ${HEIGHTS.join("/")} m)`);
const OBJ = get("objective", "ground");
console.log(OBJ === "ground" ? "Goal: spaces whose EMPTY ground a camera sees with the rest of the lot packed (so it can confirm them free)" : "Goal: spaces whose parked car a camera detects on a packed day");
const chosen = chooseCameras(candidates, MAX, { days: 2, minGain: 3, objective: OBJ, onPick: (c, gain, total) =>
  console.log(`  + ${c.interior ? "between-row pole" : "edge pole"} at (${c.p[0].toFixed(0)}, ${c.p[1].toFixed(0)}), ${c.p[2]} m up, aimed at (${c.aim.x.toFixed(0)}, ${c.aim.y.toFixed(0)}): +${gain} → ${total}/${stalls.length} spaces covered (${Math.round((total / stalls.length) * 100)}%)`) });
writeFileSync(OUT, JSON.stringify(chosen.map((c) => ({ x: c.p[0], y: c.p[1], h: c.p[2], aim: c.aim, interior: c.interior })), null, 1));
console.log(`wrote ${OUT}`);
