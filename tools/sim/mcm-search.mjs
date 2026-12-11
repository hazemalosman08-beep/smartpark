// Wide search for the best N cameras (default 5) at the Muslim Community
// Mosque lot (simulated). Tries every mount point every 4 m along the lot
// edges, on the line between back-to-back rows and on the building roofs; mount
// heights 6-20 m; every aim point on a 6 m grid over the lot (so every pan and
// tilt); lenses 60-120° (4K) and 360° fisheyes. A camera "reads" a space when
// the space is in its picture, a car there would be big enough to detect, and
// the space's EMPTY ground is seen past the cars around it on two different
// packed days (so it can confirm the space free).
//
// Whether a space's ground is seen past the cars depends only on the mount
// point and height, not the aim, so that is worked out once per mount; each
// aim and lens then only decides what is in the picture.
//
// The best set is found by greedy picks, then swapping any one camera for any
// other option while that helps, from several random starts, then fine-tuning
// each camera (mount ±2 m, aim ±3 m, lens ±10°).
//   node tools/sim/mcm-search.mjs [--n 5] [--max-height 20] [--starts 12] [--out tools/sim/mcm-best.json] [--only-fisheye]
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { camera, coverage, hits, look, lot, makeRand, mpu, parkedCar, project, stalls } from "./simCore.mjs";
import { matchByOutline, stallOutlines } from "../../src/lib/vision/parkedCars.js";

const NS = stalls.length, WORDS = Math.ceil(NS / 32);
const idx = new Map(stalls.map((s, i) => [s.id, i]));
const MINPX = 20, FISH_MINPX = 40, ROOF_H = 10;
const LENSES = [60, 75, 90, 105, 120];

// the same two packed days in every thread
function packedDays() {
  const rand = makeRand(11);
  return [0, 1].map(() => stalls.map((s) => parkedCar(s, rand)));
}
// spaces whose empty ground (with every other space taken) a camera at p sees, on both days
function groundSeen(p, days) {
  const bits = new Uint32Array(WORDS);
  stalls.forEach((s, i) => {
    const dCam = Math.hypot(s.c.x - p[0], s.c.y - p[1]);
    if (dCam > 90) return;
    const ca = Math.cos(s.angle), sa = Math.sin(s.angle);
    let ok = true;
    for (const cars of days) {
      const near = cars.filter((o) => o.stall !== s.id && Math.hypot(o.cx - p[0], o.cy - p[1]) < dCam + 3 && segDist(o.cx, o.cy, p[0], p[1], s.c.x, s.c.y) < 5);
      let seen = 0;
      for (const lx of [-1.95, -1, 0, 1, 1.95]) for (const ly of [-0.7, 0, 0.7]) {
        const q = [s.c.x + lx * ca - ly * sa, s.c.y + lx * sa + ly * ca, 0.02];
        if (!near.some((o) => hits(o, q, p))) seen += 1;
      }
      if (seen / 15 < 0.6) { ok = false; break; }
    }
    if (ok) bits[i >> 5] |= 1 << (i & 31);
  });
  return bits;
}
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
function covBits(views) {
  const bits = new Uint32Array(WORDS);
  for (const v of views) for (const c of coverage(v, { minpx: v.minpx ?? MINPX })) { const i = idx.get(c.id); bits[i >> 5] |= 1 << (i & 31); }
  return bits;
}
function viewsOf(o) {
  if (o.lens === "fisheye") {
    return [0, 1, 2, 3].map((k) => { const a = o.yaw + (k * Math.PI) / 2; const v = camera(o.x, o.y, o.x + Math.cos(a) * o.h, o.y + Math.sin(a) * o.h, o.h, 90); v.minpx = FISH_MINPX; return v; });
  }
  return [camera(o.x, o.y, o.ax, o.ay, o.h, o.lens)];
}
// spaces whose parked car the app puts in the right space (its detector box
// matched to the space's outline, as src/lib/vision/parkedCars.js does) on
// both packed days: needed so a taken space shows taken, and to follow cars parking
function matchedBits(o, days) {
  const bits = new Uint32Array(WORDS);
  for (const v of viewsOf(o)) {
    const cov = coverage(v, { minpx: v.minpx ?? MINPX });
    if (!cov.length) continue;
    const ids = new Set(cov.map((c) => c.id));
    const outlines = stallOutlines({ project: (q) => project(v, q) || { x: NaN, y: NaN } }, cov.map((c) => ({ id: c.id, center: c.stall.c, angle: c.stall.angle })));
    let ok = null;
    for (const cars of days) {
      const boxes = look(v, cars, { vis: 0.5, minpx: v.minpx ?? MINPX, targets: cars.filter((c) => ids.has(c.stall)) });
      const m = matchByOutline(outlines, boxes);
      const right = new Set([...m].filter(([id, r]) => r.vehicle.stall === id).map(([id]) => id));
      ok = ok ? new Set([...ok].filter((id) => right.has(id))) : right;
    }
    for (const id of ok) { const i = idx.get(id); bits[i >> 5] |= 1 << (i & 31); }
  }
  return bits;
}
// one option's bits: what it reads (in picture AND ground seen) and what it has in picture
function evalOption(o, seen) {
  const cov = covBits(viewsOf(o));
  const good = new Uint32Array(WORDS);
  for (let w = 0; w < WORDS; w++) good[w] = cov[w] & seen[w];
  return { cov, good };
}

if (!isMainThread && workerData.match) {
  // a worker, second pass: which parked cars each shortlisted option puts in the right space
  const days = packedDays();
  for (const o of workerData.match) parentPort.postMessage({ bits: matchedBits(o, days) });
  parentPort.postMessage({ end: true });
} else if (!isMainThread) {
  // a worker: for each mount, the ground it sees, then every aim and lens
  const days = packedDays();
  const { mounts, aims, fisheye, onlyFisheye } = workerData;
  const out = [];
  for (const m of mounts) {
    const seen = groundSeen([m.x, m.y, m.h], days);
    const opts = [];
    if (fisheye) for (const yaw of [0, Math.PI / 4]) opts.push({ ...m, lens: "fisheye", yaw });
    for (const a of onlyFisheye ? [] : aims) {
      const d = Math.hypot(a.x - m.x, a.y - m.y);
      if (d < 4 || d > 75) continue;
      for (const lens of LENSES) opts.push({ ...m, lens, ax: a.x, ay: a.y });
    }
    for (const o of opts) {
      const { cov, good } = evalOption(o, seen);
      if (pop(good) < 3) continue;
      out.push({ o, cov, good });
    }
    parentPort.postMessage({ progress: 1 });
  }
  parentPort.postMessage({ done: out });
} else {
  const argv = process.argv, get = (k, d) => { const i = argv.indexOf(`--${k}`); return i > 0 ? argv[i + 1] : d; };
  const N = Number(get("n", 5)), MAXH = Number(get("max-height", 20)), STARTS = Number(get("starts", 12)), OUT = get("out", "tools/sim/mcm-best.json");
  const KEEP_SETS = Number(get("sets", 3)), PER_MOUNT = Number(get("per-mount", 4)), STEP = Number(get("step", 4)), AIM_STEP = Number(get("aim-step", 6)), KEEP = Number(get("keep", 40000)), FISHEYE = !argv.includes("--no-fisheye"), ROOF = !argv.includes("--no-roof");
  const t0 = Date.now();

  // ---- mount points ----
  const rows = {};
  for (const s of stalls) (rows[s.label.replace(/\d+/g, "")] ||= []).push(s);
  const fps = lot.footprints.map((f) => f.points.map((q) => ({ x: q.x * mpu, y: q.y * mpu })));
  const inside = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i].y > y) !== (P[j].y > y) && x < ((P[j].x - P[i].x) * (y - P[i].y)) / (P[j].y - P[i].y) + P[i].x) c = !c; return c; };
  const spots = [];
  const areas = [];
  for (const r of Object.values(rows)) {
    const xs = r.flatMap((s) => s.poly.map((q) => q.x)), ys = r.flatMap((s) => s.poly.map((q) => q.y));
    const key = Math.min(...xs) > 120 ? "east" : "front";
    const a = areas.find((x) => x.key === key) || areas[areas.push({ key, x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }) - 1];
    a.x0 = Math.min(a.x0, ...xs); a.y0 = Math.min(a.y0, ...ys); a.x1 = Math.max(a.x1, ...xs); a.y1 = Math.max(a.y1, ...ys);
  }
  for (const a of areas) {
    const X0 = a.x0 - 2, Y0 = a.y0 - 2, X1 = a.x1 + 2, Y1 = a.y1 + 2;
    for (let x = X0; x <= X1 + 0.1; x += STEP) { spots.push({ x, y: Y0, kind: "edge" }); spots.push({ x, y: Y1, kind: "edge" }); }
    for (let y = Y0 + STEP; y < Y1; y += STEP) { spots.push({ x: X0, y, kind: "edge" }); spots.push({ x: X1, y, kind: "edge" }); }
  }
  const list = Object.values(rows).map((r) => ({ y: r.reduce((a, s) => a + s.c.y, 0) / r.length, x0: Math.min(...r.map((s) => s.c.x)), x1: Math.max(...r.map((s) => s.c.x)) }));
  for (const a of list) for (const b of list) {
    if (b.y <= a.y || b.y - a.y > 6.5 || Math.abs(a.x0 - b.x0) > 10) continue;
    for (let x = Math.max(a.x0, b.x0); x <= Math.min(a.x1, b.x1) + 0.1; x += STEP) spots.push({ x, y: (a.y + b.y) / 2, kind: "between rows" });
  }
  const poles = spots.filter((s) => !fps.some((P) => inside(s.x, s.y, P)));
  const mounts = [];
  for (const s of poles) for (const h of [6, 9, 12, 15, 20]) if (h <= MAXH) mounts.push({ ...s, h });
  if (ROOF) for (const P of fps.slice(0, 2)) for (let i = 0; i < P.length; i++) { // mosque and west building roofs
    const a = P[i], b = P[(i + 1) % P.length], L = Math.hypot(b.x - a.x, b.y - a.y);
    for (let d = 0; d <= L; d += STEP) mounts.push({ x: a.x + ((b.x - a.x) * d) / L, y: a.y + ((b.y - a.y) * d) / L, h: ROOF_H, kind: "roof" });
  }
  // ---- aim points: a 6 m grid over the parking ----
  const aims = [];
  const xs = stalls.map((s) => s.c.x), ys = stalls.map((s) => s.c.y);
  for (let x = Math.min(...xs); x <= Math.max(...xs); x += AIM_STEP) for (let y = Math.min(...ys); y <= Math.max(...ys); y += AIM_STEP)
    if (stalls.some((s) => Math.hypot(s.c.x - x, s.c.y - y) < 8)) aims.push({ x, y });
  console.log(`${mounts.length} mounts (${poles.length} pole spots × heights ≤ ${MAXH} m, plus roof spots), ${aims.length} aim points, lenses ${LENSES.join("/")}° and 360° fisheye`);

  // ---- evaluate every option, in parallel ----
  const T = Math.max(1, cpus().length);
  const parts = Array.from({ length: T }, (_, k) => mounts.filter((_, i) => i % T === k));
  let done = 0;
  const results = await Promise.all(parts.map((ms) => new Promise((res, rej) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { mounts: ms, aims, fisheye: FISHEYE, onlyFisheye: argv.includes("--only-fisheye") } });
    w.on("message", (m) => { if (m.progress) { done += 1; if (done % 100 === 0) process.stdout.write(`\r  mounts done ${done}/${mounts.length}`); } else res(m.done); });
    w.on("error", rej);
  })));
  const all = results.flat();
  // shortlist: each mount's best few aims and lenses by empty ground seen, then
  // check those against the app's car matching (slower), in parallel
  const perMount = new Map();
  for (const r of all) { const k = `${r.o.x},${r.o.y},${r.o.h},${r.o.kind}`; if (!perMount.has(k)) perMount.set(k, []); perMount.get(k).push(r); }
  const short = [...perMount.values()].flatMap((rs) => rs.sort((a, b) => pop(b.good) - pop(a.good) || pop(b.cov) - pop(a.cov)).slice(0, PER_MOUNT));
  console.log(`\r  ${all.length} options see ≥ 3 spaces' empty ground; checking car matching for the best ${PER_MOUNT} per mount (${short.length}); ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  let checked = 0;
  await Promise.all(Array.from({ length: T }, (_, k) => new Promise((res, rej) => {
    const mine = short.filter((_, i) => i % T === k); let j = 0;
    const w = new Worker(new URL(import.meta.url), { workerData: { match: mine.map((r) => r.o) } });
    w.on("message", (m) => { if (m.end) return res(); const r = mine[j++]; r.matched = m.bits; for (let x = 0; x < WORDS; x++) r.good[x] &= m.bits[x]; if (++checked % 200 === 0) process.stdout.write(`\r  matched ${checked}/${short.length}`); });
    w.on("error", rej);
  })));
  const opts = short.filter((r) => pop(r.good) >= 3).sort((a, b) => pop(b.good) - pop(a.good) || pop(b.cov) - pop(a.cov)).slice(0, KEEP);
  console.log(`\r  ${opts.length} options read ≥ 3 spaces (empty ground seen AND parked car put in the right space); ${((Date.now() - t0) / 1000).toFixed(0)} s`);

  // ---- best set of N ----
  const score = (set) => { const g = new Uint32Array(WORDS), c = new Uint32Array(WORDS); for (const k of set) for (let w = 0; w < WORDS; w++) { g[w] |= opts[k].good[w]; c[w] |= opts[k].cov[w]; } return pop(g) * 1000 + pop(c); };
  function improve(set) {
    let best = score(set), better = true;
    while (better) {
      better = false;
      for (let slot = 0; slot < set.length; slot++) {
        const g = new Uint32Array(WORDS), c = new Uint32Array(WORDS);
        set.forEach((k, j) => { if (j !== slot) for (let w = 0; w < WORDS; w++) { g[w] |= opts[k].good[w]; c[w] |= opts[k].cov[w]; } });
        let pick = set[slot];
        for (let k = 0; k < opts.length; k++) {
          let sg = 0, sc = 0;
          for (let w = 0; w < WORDS; w++) { sg += pop32(g[w] | opts[k].good[w]); sc += pop32(c[w] | opts[k].cov[w]); }
          const s = sg * 1000 + sc;
          if (s > best) { best = s; pick = k; better = true; }
        }
        set[slot] = pick;
      }
    }
    return { set, best };
  }
  const rand = makeRand(5);
  const found = [];
  for (let start = 0; start < STARTS; start++) {
    // start 0: greedy; others: greedy from a random first camera among the 200 best
    const set = [];
    const ranked = opts.map((o, k) => [pop(o.good), k]).sort((a, b) => b[0] - a[0]);
    if (start > 0) set.push(ranked[Math.floor(rand() * 200)][1]);
    while (set.length < N) {
      const g = new Uint32Array(WORDS); for (const k of set) for (let w = 0; w < WORDS; w++) g[w] |= opts[k].good[w];
      let pick = -1, gain = -1;
      for (let k = 0; k < opts.length; k++) { let s = 0; for (let w = 0; w < WORDS; w++) s += pop32(g[w] | opts[k].good[w]); if (s > gain) { gain = s; pick = k; } }
      set.push(pick);
    }
    const r = improve(set);
    console.log(`  start ${start + 1}: ${Math.floor(r.best / 1000)} spaces readable`);
    const key = [...r.set].sort((a, b) => a - b).join(",");
    if (!found.some((f) => f.key === key)) found.push({ key, set: [...r.set], best: r.best });
  }
  found.sort((a, b) => b.best - a.best);
  for (let rank = 0; rank < Math.min(KEEP_SETS, found.length); rank++) await finish(found[rank], rank === 0 ? OUT : OUT.replace(/\.json$/, `-${rank + 1}.json`));
  console.log(`(${((Date.now() - t0) / 1000).toFixed(0)} s)`);
  process.exit(0);
  async function finish(top, OUT) {

  // ---- fine-tune each camera ----
  const days = packedDays();
  const seenCache = new Map();
  const seenAt = (o) => { const k = `${o.x.toFixed(2)},${o.y.toFixed(2)},${o.h}`; if (!seenCache.has(k)) seenCache.set(k, groundSeen([o.x, o.y, o.h], days)); return seenCache.get(k); };
  let chosen = top.set.map((k) => ({ ...opts[k] }));
  const total = (cs) => { const g = new Uint32Array(WORDS), c = new Uint32Array(WORDS); for (const x of cs) for (let w = 0; w < WORDS; w++) { g[w] |= x.good[w]; c[w] |= x.cov[w]; } return pop(g) * 1000 + pop(c); };
  let best = total(chosen), moved = true, rounds = 0;
  while (moved && rounds++ < 6) {
    moved = false;
    for (let i = 0; i < chosen.length; i++) {
      const o = chosen[i].o, tries = [];
      for (const [dx, dy] of [[-2, 0], [2, 0], [0, -2], [0, 2]]) {
        if (o.kind === "between rows" && dy) continue; // stays on its line
        tries.push({ ...o, x: o.x + dx, y: o.y + dy });
      }
      if (o.lens === "fisheye") for (const d of [-0.2, 0.2]) tries.push({ ...o, yaw: o.yaw + d });
      else {
        for (const [ax, ay] of [[-3, 0], [3, 0], [0, -3], [0, 3]]) tries.push({ ...o, ax: o.ax + ax, ay: o.ay + ay });
        for (const dl of [-15, -5, 5, 15]) if (o.lens + dl >= 50 && o.lens + dl <= 120) tries.push({ ...o, lens: o.lens + dl });
      }
      for (const t of tries) {
        const r = { o: t, ...evalOption(t, seenAt(t)) };
        const mb = matchedBits(t, days); for (let x = 0; x < WORDS; x++) r.good[x] &= mb[x];
        const cs = chosen.map((c, j) => (j === i ? r : c)), s = total(cs);
        if (s > best) { best = s; chosen = cs; moved = true; }
      }
    }
    console.log(`  fine-tune round ${rounds}: ${Math.floor(best / 1000)} spaces readable`);
  }

  // ---- report ----
  const g = new Uint32Array(WORDS); let n = 0;
  console.log(`\nBest ${N} cameras (mount height ≤ ${MAXH} m): ${Math.floor(best / 1000)}/${NS} spaces readable (${Math.round((Math.floor(best / 1000) / NS) * 100)}%), ${best % 1000} in some picture`);
  const order = []; const left = [...chosen];
  while (left.length) { // list in the order that adds most
    let bi = 0, bg = -1; left.forEach((c, i) => { let s = 0; for (let w = 0; w < WORDS; w++) s += pop32(g[w] | c.good[w]); if (s > bg) { bg = s; bi = i; } });
    const c = left.splice(bi, 1)[0]; for (let w = 0; w < WORDS; w++) g[w] |= c.good[w]; order.push(c);
    const o = c.o; n += 1;
    console.log(`  ${n}. ${o.kind === "roof" ? "roof mast" : o.kind === "edge" ? "pole at the lot edge" : "pole between rows"} at (${o.x.toFixed(0)}, ${o.y.toFixed(0)}), ${o.h} m, ${o.lens === "fisheye" ? "360° fisheye" : `${o.lens}° lens aimed at (${o.ax.toFixed(0)}, ${o.ay.toFixed(0)})`} → ${pop(g)} spaces`);
  }
  writeFileSync(OUT, JSON.stringify(order.flatMap((c, u) => viewsOf(c.o).map((v) => ({ unit: u, kind: `${c.o.kind === "roof" ? "roof" : "pole"} ${c.o.lens === "fisheye" ? "360° fisheye" : `${c.o.lens}°`}`, x: v.p[0], y: v.p[1], h: v.p[2], aim: v.aim, fov: c.o.lens === "fisheye" ? 90 : c.o.lens, minpx: v.minpx ?? MINPX, interior: c.o.kind === "between rows" }))), null, 1));
  console.log(`wrote ${OUT}`);
  }
}

function pop32(x) { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; }
function pop(b) { let s = 0; for (let w = 0; w < b.length; w++) s += pop32(b[w]); return s; }
