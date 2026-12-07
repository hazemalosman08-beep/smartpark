// At most N cameras (default 5) for the Muslim Community Mosque lot (simulated).
// With few cameras each one has to look more steeply down between the cars, so
// this tries, as one "camera" each:
//   pole    one 4K camera (90° or 110° lens) on a 12, 15 or 20 m pole, at the lot
//           edges or between back-to-back rows
//   roof    one 4K camera on a short mast on the mosque or west building roof (10 m)
//   fisheye one 360° camera (12 MP fisheye) on a pole, looking all round: modelled
//           as 4 views each 90° wide, tilted 45° down, with half the 4K camera's
//           pixels per degree (a car must be 40 px tall instead of 20)
// and picks them one at a time by how many more spaces they make confirmable
// free on a packed day (the empty space's ground seen past the cars around it).
//   node tools/sim/mcm-placement5.mjs [--max 5] [--kinds pole,roof,fisheye] [--out tools/sim/mcm-layout5.json]
import { writeFileSync } from "node:fs";
import { camera, candidateCameras, coverage, emptyGroundSeen, lot, makeRand, mpu, parkedCar, stalls } from "./simCore.mjs";

const argv = process.argv, get = (k, d) => { const i = argv.indexOf(`--${k}`); return i > 0 ? argv[i + 1] : d; };
const MAX = Number(get("max", 5)), KINDS = get("kinds", "pole,roof,fisheye").split(","), OUT = get("out", "tools/sim/mcm-layout5.json");
const MINPX = 20, FISH_MINPX = 40, HEIGHTS = get("heights", "12,15,20").split(",").map(Number);

const units = [];
if (KINDS.includes("pole")) for (const h of HEIGHTS) for (const fov of [90, 110]) {
  for (const c of candidateCameras(h, { fov, interior: true, maxAim: 80 })) units.push({ kind: `pole ${fov}°`, views: [c] });
}
// spots every 8 m along the building walls (outside the footprint by 1 m)
const half = (r) => { const out = {}; for (const s of stalls) (out[s.label.replace(/\d+/g, "")] ||= []).push(s); return Object.values(out).flatMap((r) => { r.sort((a, b) => a.c.x - b.c.x); return [r.slice(0, r.length / 2), r.slice(r.length / 2)]; }).map((h) => ({ x: h.reduce((a, s) => a + s.c.x, 0) / h.length, y: h.reduce((a, s) => a + s.c.y, 0) / h.length })); };
const targets = half();
if (KINDS.includes("roof")) for (const fp of lot.footprints.filter((f) => /mosque|west/.test(f.id))) {
  const P = fp.points.map((q) => ({ x: q.x * mpu, y: q.y * mpu }));
  for (let i = 0; i < P.length; i++) {
    const a = P[i], b = P[(i + 1) % P.length], L = Math.hypot(b.x - a.x, b.y - a.y);
    for (let d = 0; d <= L; d += 8) {
      const x = a.x + ((b.x - a.x) * d) / L, y = a.y + ((b.y - a.y) * d) / L;
      for (const fov of [90, 110]) for (const t of targets) {
        if (Math.hypot(t.x - x, t.y - y) > 80) continue;
        const c = camera(x, y, t.x, t.y, 10, fov); c.cov = coverage(c, { minpx: MINPX });
        if (c.cov.length) units.push({ kind: `roof ${fov}°`, views: [c] });
      }
    }
  }
}
if (KINDS.includes("fisheye")) {
  const spots = new Map();
  for (const c of candidateCameras(12, { interior: true, maxAim: 80 })) spots.set(`${c.p[0].toFixed(1)},${c.p[1].toFixed(1)}`, { x: c.p[0], y: c.p[1], interior: c.interior });
  for (const s of spots.values()) for (const h of [9, 12, 15, 20].filter((h) => h <= Math.max(...HEIGHTS))) {
    const views = [[1, 0], [0, 1], [-1, 0], [0, -1]].map(([dx, dy]) => { const c = camera(s.x, s.y, s.x + dx * h, s.y + dy * h, h, 90); c.minpx = FISH_MINPX; c.cov = coverage(c, { minpx: FISH_MINPX }); c.interior = s.interior; return c; });
    if (views.some((v) => v.cov.length)) units.push({ kind: "360° fisheye", views });
  }
}
console.log(`${units.length} options (${KINDS.join(", ")})`);

const rand = makeRand(7);
const packed = stalls.map((s) => parkedCar(s, rand));
for (const u of units) u.good = new Set(u.views.flatMap((v) => v.cov.filter((c) => emptyGroundSeen(v, c.stall, packed) >= 0.6).map((c) => c.id)));
const chosen = [], good = new Set();
for (let n = 1; n <= MAX; n++) {
  let pick = null, gain = 0;
  for (const u of units) { if (chosen.includes(u)) continue; let g = 0; for (const id of u.good) if (!good.has(id)) g += 1; if (g > gain) { gain = g; pick = u; } }
  if (!pick) break;
  chosen.push(pick); for (const id of pick.good) good.add(id);
  const v = pick.views[0];
  console.log(`  + ${pick.kind}, ${v.p[2]} m, at (${v.p[0].toFixed(0)}, ${v.p[1].toFixed(0)})${pick.views.length === 1 ? `, aimed at (${v.aim.x.toFixed(0)}, ${v.aim.y.toFixed(0)})` : ""}: +${gain} → ${good.size}/${stalls.length} (${Math.round((good.size / stalls.length) * 100)}%)`);
}
writeFileSync(OUT, JSON.stringify(chosen.flatMap((u, k) => u.views.map((c) => ({ unit: k, kind: u.kind, x: c.p[0], y: c.p[1], h: c.p[2], aim: c.aim, fov: Math.round((2 * Math.atan(1920 / c.fx) * 180) / Math.PI), minpx: c.minpx ?? MINPX, interior: c.interior }))), null, 1));
console.log(`wrote ${OUT}`);
