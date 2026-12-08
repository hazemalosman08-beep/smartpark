// A Jumu'ah at the Muslim Community Mosque lot, second by second (see
// simDay.mjs): three ways of reading the lot are compared at half time and at
// the peak:
//   old       the app's previous matching (bottom of each car's box), one look
//   snapshot  outline matching + "free only where the empty ground is seen", one look
//   ledger    snapshot + following cars as they park and leave (the app code now)
//
// NOT simulated: the car detector (a car counts as detected when at least
// --vis of it is in view and it is --minpx tall), the pavement check and the
// tracker. Real misses come on top.
//
//   node tools/sim/mcm-timeline.mjs [--layout tools/sim/mcm-best-20.json] [--cams 5] [--height 12] [--vis 0.5] [--minpx 20] [--seed 3] [--no-pavement] [--dump file]
import { readFileSync, writeFileSync } from "node:fs";
import { W, H, camera, candidateCameras, chooseCameras, look, project, stalls } from "./simCore.mjs";
import { runDay } from "./simDay.mjs";

const arg = (k, d) => { const i = process.argv.indexOf(`--${k}`); return i > 0 ? Number(process.argv[i + 1]) : d; };
const PAVEMENT = !process.argv.includes("--no-pavement");
const DUMP = (() => { const i = process.argv.indexOf("--dump"); return i > 0 ? process.argv[i + 1] : null; })();
const HEIGHT = arg("height", 12), NCAMS = arg("cams", 6), VIS = arg("vis", 0.5), MINPX = arg("minpx", 20), SEED = arg("seed", 3);
const LAYOUT = (() => { const i = process.argv.indexOf("--layout"); return i > 0 ? process.argv[i + 1] : null; })();
// without a layout: the cameras the old placement search picks at --height
const layoutViews = LAYOUT ? JSON.parse(readFileSync(LAYOUT, "utf8"))
  : chooseCameras(candidateCameras(HEIGHT, { minpx: MINPX }), NCAMS, { vis: VIS, minpx: MINPX }).map((c) => ({ x: c.p[0], y: c.p[1], h: c.p[2], aim: c.aim, fov: 90 }));

const checkpoints = [];
const day = runDay({ layoutViews, seed: SEED, ncams: NCAMS, vis: VIS, minpx: MINPX, pavement: PAVEMENT });
let r = day.next();
while (!r.done) { checkpoints.push(r.value); r = day.next(); }
const { stats, cams } = r.value;
const units = [...new Set(cams.map((c) => c.unit))];
if (DUMP) { const c = checkpoints[checkpoints.length - 1]; dump(c.cars, c.still, c); }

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
