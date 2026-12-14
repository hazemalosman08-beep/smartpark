// Camera configurations for the Muslim Community Mosque lot (simulated):
// N cameras on P poles of one height (several cameras may share a pole, each
// aimed its own way), at 4K or 8K, lenses 30-120°. For each configuration the
// best poles, aims and lenses are searched, then the layout is run through the
// simulated Jumu'ah (simDay.mjs) on several days.
//
// A camera "reads" a space when the space is wholly in its picture, a car there
// is ≥ 20 px tall, the space's EMPTY ground is seen past the cars around it on
// two packed days (sedans, SUVs, pickups and vans), and a car parked there is
// matched to the right space by the app's own outline matching.
//
// NOT simulated: the car detector itself (a car counts as detected when ≥ 50%
// of it is in view and ≥ 20 px tall), trees and lamp posts (none are mapped
// here), pole sway in wind, rain, night and glare. Real misses come on top.
//
//   node tools/sim/mcm-poles.mjs --cams 4 --poles 1 --height 30 --res 8k [--lenses 30,45,60,75,90,105,120] [--out file.json]
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { writeFileSync } from "node:fs";
import { cpus } from "node:os";
import { camera, coverage, hits, look, lot, makeRand, mpu, parkedCar, project, setResolution, stalls } from "./simCore.mjs";
import { matchByOutline, stallOutlines } from "../../src/lib/vision/parkedCars.js";
import { runDay } from "./simDay.mjs";

const RES = { "4k": [3840, 2160], "8k": [7680, 4320] };
const NS = stalls.length, WORDS = Math.ceil(NS / 32);
const idx = new Map(stalls.map((s, i) => [s.id, i]));
const MINPX = 20, VIS = 0.5;

function packedDays() {
  const rand = makeRand(11);
  return [0, 1].map(() => stalls.map((s) => parkedCar(s, rand)));
}
function segDist(px, py, ax, ay, bx, by) {
  const dx = bx - ax, dy = by - ay, L = dx * dx + dy * dy || 1;
  const t = Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / L));
  return Math.hypot(px - ax - t * dx, py - ay - t * dy);
}
// spaces whose empty ground (every other space taken) a camera at p sees, on both packed days
function groundSeen(p, days) {
  const bits = new Uint32Array(WORDS);
  stalls.forEach((s, i) => {
    const dCam = Math.hypot(s.c.x - p[0], s.c.y - p[1]);
    const ca = Math.cos(s.angle), sa = Math.sin(s.angle);
    for (const cars of days) {
      const near = cars.filter((o) => o.stall !== s.id && Math.hypot(o.cx - p[0], o.cy - p[1]) < dCam + 3 && segDist(o.cx, o.cy, p[0], p[1], s.c.x, s.c.y) < 5);
      let seen = 0;
      for (const lx of [-1.95, -1, 0, 1, 1.95]) for (const ly of [-0.7, 0, 0.7]) {
        const q = [s.c.x + lx * ca - ly * sa, s.c.y + lx * sa + ly * ca, 0.02];
        if (!near.some((o) => hits(o, q, p))) seen += 1;
      }
      if (seen / 15 < 0.6) return;
    }
    bits[i >> 5] |= 1 << (i & 31);
  });
  return bits;
}
const viewOf = (o) => camera(o.x, o.y, o.ax, o.ay, o.h, o.lens);
function covBits(v) {
  const bits = new Uint32Array(WORDS);
  for (const c of coverage(v, { minpx: MINPX })) { const i = idx.get(c.id); bits[i >> 5] |= 1 << (i & 31); }
  return bits;
}
// parked cars the app's outline matching puts in the right space, on both packed days
function matchedBits(o, days) {
  const bits = new Uint32Array(WORDS);
  const v = viewOf(o);
  const cov = coverage(v, { minpx: MINPX });
  if (!cov.length) return bits;
  const ids = new Set(cov.map((c) => c.id));
  const outlines = stallOutlines({ project: (q) => project(v, q) || { x: NaN, y: NaN } }, cov.map((c) => ({ id: c.id, center: c.stall.c, angle: c.stall.angle })));
  let ok = null;
  for (const cars of days) {
    const boxes = look(v, cars, { vis: VIS, minpx: MINPX, targets: cars.filter((c) => ids.has(c.stall)) });
    const m = matchByOutline(outlines, boxes);
    const right = new Set([...m].filter(([id, r]) => r.vehicle.stall === id).map(([id]) => id));
    ok = ok ? new Set([...ok].filter((id) => right.has(id))) : right;
  }
  for (const id of ok) { const i = idx.get(id); bits[i >> 5] |= 1 << (i & 31); }
  return bits;
}
function pop32(x) { x -= (x >>> 1) & 0x55555555; x = (x & 0x33333333) + ((x >>> 2) & 0x33333333); return (((x + (x >>> 4)) & 0x0f0f0f0f) * 0x01010101) >>> 24; }
function pop(b) { let s = 0; for (let w = 0; w < b.length; w++) s += pop32(b[w]); return s; }
const orInto = (a, b) => { for (let w = 0; w < WORDS; w++) a[w] |= b[w]; };
const gainOf = (have, b) => { let s = 0; for (let w = 0; w < WORDS; w++) s += pop32(b[w] & ~have[w]); return s; };

if (!isMainThread) {
  // one worker: for each pole spot, a short list of aims per lens that read different spaces
  const { spots, aims, lenses, h, res, perLens, maxAim } = workerData;
  setResolution(...RES[res]);
  const days = packedDays();
  for (const sp of spots) {
    const seen = groundSeen([sp.x, sp.y, h], days);
    const short = [];
    for (const lens of lenses) {
      const cands = [];
      for (const a of aims) {
        const d = Math.hypot(a.x - sp.x, a.y - sp.y);
        if (d < 4 || d > maxAim) continue;
        const o = { x: sp.x, y: sp.y, h, kind: sp.kind, lens, ax: a.x, ay: a.y };
        const cov = covBits(viewOf(o));
        const good = new Uint32Array(WORDS); for (let w = 0; w < WORDS; w++) good[w] = cov[w] & seen[w];
        if (pop(good) >= 3) cands.push({ o, cov, good });
      }
      // greedy: aims that add the most new spaces, so the list covers every direction
      const have = new Uint32Array(WORDS);
      for (let n = 0; n < perLens && cands.length; n++) {
        let bi = -1, bg = 0;
        cands.forEach((c, i) => { const g = gainOf(have, c.good) * 1000 + pop(c.good); if (g > bg) { bg = g; bi = i; } });
        if (bi < 0 || bg < 3000) break;
        const c = cands.splice(bi, 1)[0];
        orInto(have, c.good);
        short.push(c);
      }
    }
    for (const c of short) { const mb = matchedBits(c.o, days); for (let w = 0; w < WORDS; w++) c.good[w] &= mb[w]; }
    parentPort.postMessage({ spot: sp.i, short: short.filter((c) => pop(c.good) >= 3) });
  }
  parentPort.postMessage({ end: true });
} else {
  const argv = process.argv, get = (k, d) => { const i = argv.indexOf(`--${k}`); return i > 0 ? argv[i + 1] : d; };
  const NC = Number(get("cams", 4)), NP = Number(get("poles", 1)), HGT = Number(get("height", 30)), RESK = get("res", "4k");
  const LENSES = get("lenses", "30,45,60,75,90,105,120").split(",").map(Number);
  const OUT = get("out", null), STEP = Number(get("step", 4)), AIM_STEP = Number(get("aim-step", 6)), PER_LENS = Number(get("per-lens", 6)), STARTS = Number(get("starts", 10)), SEEDS = get("days", "3,4,5").split(",").map(Number);
  const PER_POLE = Math.ceil(NC / NP);
  setResolution(...RES[RESK]);
  const t0 = Date.now();

  // ---- pole spots: around each parking area and on the islands between back-to-back rows ----
  const rows = {};
  for (const s of stalls) (rows[s.label.replace(/\d+/g, "")] ||= []).push(s);
  const fps = lot.footprints.map((f) => f.points.map((q) => ({ x: q.x * mpu, y: q.y * mpu })));
  const inside = (x, y, P) => { let c = false; for (let i = 0, j = P.length - 1; i < P.length; j = i++) if ((P[i].y > y) !== (P[j].y > y) && x < ((P[j].x - P[i].x) * (y - P[i].y)) / (P[j].y - P[i].y) + P[i].x) c = !c; return c; };
  const spots = [], areas = [];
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
    for (let x = Math.max(a.x0, b.x0); x <= Math.min(a.x1, b.x1) + 0.1; x += STEP) spots.push({ x, y: (a.y + b.y) / 2, kind: "island" });
  }
  const poles = spots.filter((s) => !fps.some((P) => inside(s.x, s.y, P))).map((s, i) => ({ ...s, i }));
  const aims = [];
  const xs = stalls.map((s) => s.c.x), ys = stalls.map((s) => s.c.y);
  for (let x = Math.min(...xs); x <= Math.max(...xs); x += AIM_STEP) for (let y = Math.min(...ys); y <= Math.max(...ys); y += AIM_STEP)
    if (stalls.some((s) => Math.hypot(s.c.x - x, s.c.y - y) < 8)) aims.push({ x, y });
  const maxAim = Number(get("max-aim", 160)); // aim points up to this far from the pole (m)

  // ---- per pole spot, its options (in parallel) ----
  const T = Math.max(1, cpus().length);
  const opts = [];
  let done = 0;
  await Promise.all(Array.from({ length: T }, (_, k) => new Promise((res, rej) => {
    const w = new Worker(new URL(import.meta.url), { workerData: { spots: poles.filter((_, i) => i % T === k), aims, lenses: LENSES, h: HGT, res: RESK, perLens: PER_LENS, maxAim } });
    w.on("message", (m) => { if (m.end) return res(); for (const c of m.short) opts.push({ ...c, spot: m.spot }); if (++done % 20 === 0) process.stderr.write(`\r  pole spots ${done}/${poles.length}`); });
    w.on("error", rej);
  })));
  process.stderr.write(`\r  ${poles.length} pole spots, ${opts.length} camera options; ${((Date.now() - t0) / 1000).toFixed(0)} s\n`);

  // ---- best layout: at most NP poles, at most PER_POLE cameras each, NC cameras ----
  function bestLayout(allowed) {
    const pool = opts.filter((o) => allowed.includes(o.o.lens));
    if (!pool.length) return null;
    const valid = (set) => { const per = new Map(); for (const k of set) per.set(pool[k].spot, (per.get(pool[k].spot) || 0) + 1); return per.size <= NP && [...per.values()].every((n) => n <= PER_POLE); };
    const score = (set) => { const g = new Uint32Array(WORDS), c = new Uint32Array(WORDS); for (const k of set) { orInto(g, pool[k].good); orInto(c, pool[k].cov); } return pop(g) * 1000 + pop(c); };
    const rand = makeRand(5);
    const ranked = pool.map((o, k) => [pop(o.good), k]).sort((a, b) => b[0] - a[0]);
    let best = null;
    for (let start = 0; start < STARTS; start++) {
      const set = start ? [ranked[Math.floor(rand() * Math.min(300, ranked.length))][1]] : [];
      while (set.length < NC) {
        let pick = -1, s0 = -1;
        for (let k = 0; k < pool.length; k++) { if (set.includes(k) || !valid([...set, k])) continue; const s = score([...set, k]); if (s > s0) { s0 = s; pick = k; } }
        if (pick < 0) break;
        set.push(pick);
      }
      // swap any one camera for any other while it helps (whole pole moves too, when it is a pole's only camera)
      let cur = score(set), better = true;
      while (better) {
        better = false;
        for (let slot = 0; slot < set.length; slot++) {
          for (let k = 0; k < pool.length; k++) {
            if (set.includes(k)) continue;
            const trial = set.map((x, j) => (j === slot ? k : x));
            if (!valid(trial)) continue;
            const s = score(trial);
            if (s > cur) { cur = s; set[slot] = k; better = true; }
          }
        }
        // move a whole pole (all its cameras) to another spot's best options
        if (!better && NP < NC) {
          const spotsUsed = [...new Set(set.map((k) => pool[k].spot))];
          for (const sp of spotsUsed) {
            const keep = set.filter((k) => pool[k].spot !== sp), need = set.length - keep.length;
            for (const other of new Set(pool.map((o) => o.spot))) {
              if (spotsUsed.includes(other)) continue;
              const trial = [...keep];
              for (let n = 0; n < need; n++) {
                let pick = -1, s0 = -1;
                pool.forEach((o, k) => { if (o.spot !== other || trial.includes(k)) return; const s = score([...trial, k]); if (s > s0) { s0 = s; pick = k; } });
                if (pick < 0) break;
                trial.push(pick);
              }
              if (trial.length === set.length && valid(trial)) { const s = score(trial); if (s > cur) { cur = s; set.splice(0, set.length, ...trial); better = true; break; } }
            }
            if (better) break;
          }
        }
      }
      if (!best || cur > best.cur) best = { set: [...set], cur };
    }
    const cams = best.set.map((k) => pool[k]);
    return { readable: Math.floor(best.cur / 1000), inPicture: best.cur % 1000, cams };
  }

  // ---- the simulated day, on several days ----
  function runDays(views) {
    const out = [];
    for (const seed of SEEDS) {
      const day = runDay({ layoutViews: views, seed, vis: VIS, minpx: MINPX });
      const checks = []; let r = day.next();
      while (!r.done) { if (r.value.type === "check") checks.push(r.value); r = day.next(); }
      for (const c of checks) {
        const st = c.methods.ledger;
        let right = 0, unknown = 0, freeButTaken = 0, takenButFree = 0, shownFree = 0, reallyFree = 0, freeFound = 0;
        for (const s of stalls) {
          const v = st.get(s.id), taken = c.truth.has(s.id);
          if (!taken) reallyFree += 1;
          if (!v || v === "unknown") { unknown += 1; continue; }
          if (v === "free") { shownFree += 1; if (taken) freeButTaken += 1; else freeFound += 1; }
          if (v === "occupied" && !taken) takenButFree += 1;
          if ((v === "free") === !taken) right += 1;
        }
        out.push({ seed, t: c.t, right, unknown, freeButTaken, takenButFree, shownFree, reallyFree, freeFound, stats: r.value.stats });
      }
    }
    return out;
  }

  const result = { config: { cams: NC, poles: NP, perPole: PER_POLE, height: HGT, res: RESK }, spaces: NS, variants: [] };
  for (const allowed of [LENSES, ...LENSES.map((l) => [l])]) {
    const b = bestLayout(allowed);
    if (!b) { result.variants.push({ lenses: allowed, readable: 0 }); continue; }
    const views = b.cams.map((c) => {
      const units = [...new Set(b.cams.map((x) => x.spot))];
      return { unit: units.indexOf(c.spot), kind: `${c.o.kind === "island" ? "pole on an island" : "pole at the lot edge"} ${c.o.lens}°`, x: c.o.x, y: c.o.y, h: c.o.h, aim: { x: c.o.ax, y: c.o.ay }, fov: c.o.lens, minpx: MINPX, interior: c.o.kind === "island" };
    });
    // spaces in no camera's reading (blind spots), by row
    const g = new Uint32Array(WORDS); for (const c of b.cams) orInto(g, c.good);
    const blind = stalls.filter((s, i) => !(g[i >> 5] & (1 << (i & 31)))).map((s) => s.label);
    // pixels a car gets at the farthest space each camera reads
    const minCarPx = b.cams.map((c) => { const v = viewOf(c.o); let m = Infinity; for (const cv of coverage(v, { minpx: MINPX })) { const i = idx.get(cv.id); if (!(c.good[i >> 5] & (1 << (i & 31)))) continue; const top = project(v, [cv.stall.c.x, cv.stall.c.y, 1.45]), bot = project(v, [cv.stall.c.x, cv.stall.c.y, 0]); m = Math.min(m, Math.abs(bot.y - top.y)); } return Math.round(m); });
    const days = allowed.length > 1 ? runDays(views) : null;
    result.variants.push({ lenses: allowed, readable: b.readable, inPicture: b.inPicture, blind, minCarPx, views, days });
    process.stderr.write(`  lenses ${allowed.join("/")}: ${b.readable}/${NS} readable${days ? `; days run` : ""} (${((Date.now() - t0) / 1000).toFixed(0)} s)\n`);
  }
  const main = result.variants[0];
  if (main.days) {
    const peak = main.days.filter((d) => d.t === Math.max(...main.days.map((x) => x.t))), half = main.days.filter((d) => d.t !== peak[0].t);
    const avg = (arr, f) => arr.reduce((a, d) => a + f(d), 0) / arr.length;
    console.log(`${NC} camera(s) on ${NP} pole(s), ${HGT} m, ${RESK}: ${main.readable}/${NS} readable (${main.views.map((v) => v.fov + "°").join(", ")}); accuracy half-full ${(avg(half, (d) => d.right) / NS * 100).toFixed(1)}%, peak ${(avg(peak, (d) => d.right) / NS * 100).toFixed(1)}%; shown free but taken: ${avg(main.days, (d) => d.freeButTaken).toFixed(1)} per check`);
  }
  if (OUT) writeFileSync(OUT, JSON.stringify(result, null, 1));
  process.exit(0);
}
