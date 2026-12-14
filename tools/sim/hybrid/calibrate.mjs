// Occlusion table for the hybrid simulator, measured with the ray-cast
// camera simulation (simCore: real car sizes, cars hiding cars).
//
// For a camera h metres up, looking at one space with the lot ~90% full:
//   free-readable: enough of the EMPTY space's ground is seen past the
//                  neighbouring cars (emptyGroundSeen >= 0.5), and
//   car-readable:  a car parked there would be >= 50% visible.
// Binned by the elevation angle (camera above the space) and by the angle
// between the line of sight and the space's long axis (0: looking straight
// into the space from the aisle; 90: looking along the row, across the cars).
// Usage: node tools/sim/hybrid/calibrate.mjs > tools/sim/hybrid/occlusion.json
import { camera, emptyGroundSeen, look, makeRand, scene, stalls } from "../simCore.mjs";

const HEIGHTS = [6, 10, 15, 20, 30, 45, 60];
const E_BINS = [0, 5, 10, 15, 20, 30, 45, 90];
const A_BINS = [0, 30, 60, 90.01];
const xs = stalls.map((s) => s.c.x), ys = stalls.map((s) => s.c.y);
const X0 = Math.min(...xs) - 4, X1 = Math.max(...xs) + 4, Y0 = Math.min(...ys) - 4, Y1 = Math.max(...ys) + 4;
const spots = [];
for (const fx of [0, 0.25, 0.5, 0.75, 1]) { spots.push({ x: X0 + (X1 - X0) * fx, y: Y0 }); spots.push({ x: X0 + (X1 - X0) * fx, y: Y1 }); }
spots.push({ x: X0, y: (Y0 + Y1) / 2 }, { x: X1, y: (Y0 + Y1) / 2 });
const cnt = {}; // key -> [n, free, car, both]
const key = (e, a) => `${E_BINS.findIndex((b, i) => e >= b && e < E_BINS[i + 1])}|${A_BINS.findIndex((b, i) => a >= b && a < A_BINS[i + 1])}`;
for (const seed of [11, 12]) {
  const rand = makeRand(seed);
  const cars = scene(0.9, rand);
  const carOf = new Map(cars.map((c) => [c.stall, c]));
  for (const h of HEIGHTS) for (const sp of spots) for (let k = seed % 2; k < stalls.length; k += 2) {
    const s = stalls[k];
    const d = Math.hypot(s.c.x - sp.x, s.c.y - sp.y);
    if (d < 3 || d > 200) continue;
    const cam = camera(sp.x, sp.y, s.c.x, s.c.y, h, 20);
    const others = cars.filter((c) => c.stall !== s.id);
    const free = emptyGroundSeen(cam, s, others) >= 0.5;
    const mine = carOf.get(s.id) || { stall: s.id, cx: s.c.x, cy: s.c.y, a: s.angle, L: 4.8, Wd: 1.95, Hh: 1.75 };
    const car = look(cam, [...others, mine], { minpx: 0, targets: [mine] }).length > 0;
    const e = (Math.atan2(h, d) * 180) / Math.PI;
    const view = Math.atan2(s.c.y - sp.y, s.c.x - sp.x);
    let a = Math.abs(((view - s.angle) * 180) / Math.PI) % 180; if (a > 90) a = 180 - a;
    const kk = key(e, a);
    const c = (cnt[kk] ||= [0, 0, 0, 0]);
    c[0] += 1; c[1] += free; c[2] += car; c[3] += free && car;
  }
}
const table = {};
for (const [k, [n, f, c, b]] of Object.entries(cnt)) table[k] = { n, free: +(f / n).toFixed(3), car: +(c / n).toFixed(3), both: +(b / n).toFixed(3) };
console.log(JSON.stringify({ note: "P(space readable) at 90% full, from tools/sim/simCore.mjs ray casting (mosque lot). Keys: elevationBin|angleBin.", elevationBins: E_BINS, angleBins: A_BINS, table }, null, 1));
