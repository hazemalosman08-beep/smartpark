// Run from repository root with node scripts/finder-sim.mjs [seed] [replicates].
// Simulation only. Geometry from SmartPark's connected demo plan (see
// siteBuildings.js and lotLinks.js for OSM / OpenFreeMap attribution).
// Add a fifth argument for a paired exact-bay and immediate-neighbour CSV.
// node scripts/finder-sim.mjs 773301 3 errors.csv sights.csv > metrics.json
import { evaluateSights, classify } from "./sight-sim.mjs";
import { linkedPlan } from "../src/lib/world/linkedPlan.js";
import { mosqueLots, mosque, driveway } from "../src/lib/world/lotLinks.js";
import { withGuideLandmarks } from "../src/lib/world/guideLandmarks.js";
import { deriveLot } from "../src/lib/vision/lot.js";
import { angle, aim, bearingToCar } from "../src/lib/finder.js";
import {
  localFeatures,
  matchPaint,
  groundRay,
  fitCorners,
  alignmentSession,
  nearbyMap,
  corrected,
} from "../src/lib/visualCalibration.js";
import { writeFileSync } from "node:fs";
const seed = +(process.argv[2] || 61229),
  reps = +(process.argv[3] || 1);
let seq = seed >>> 0;
const rand = () => {
  seq = (Math.imul(1664525, seq) + 1013904223) >>> 0;
  return seq / 4294967296;
};
const noise = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(rand() * Math.PI * 2);
const calibration = linkedPlan({ first: mosqueLots[0], second: mosqueLots[1], link: driveway });
const lot = withGuideLandmarks(deriveLot(calibration), { calibration }, mosque, [], 220);
const deg = Math.PI / 180,
  xy = (p) => [p.x, p.y],
  dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const rows = lot.stalls.map((s) => s.poly.map(xy));
const layout = { geographic: true, rows, buildings: lot.footprints.map((f) => f.points.map(xy)) };
const w = 180,
  h = 320,
  aspect = w / h;
const environments = [
  { name: "clear", gps: 1.7, compass: 6, tilt: 0.55, paint: 164, load: 0.28, shake: 1 },
  { name: "busy", gps: 3, compass: 10, tilt: 1, paint: 123, load: 0.78, shake: 2 },
  { name: "difficult", gps: 5, compass: 15, tilt: 1.7, paint: 53, load: 0.88, shake: 3 },
];
// Independent forward projection. Render strips, ground and rectangular occluders
// to RGBA before giving the production matcher any image information.
function scene(eye, yaw, pitch, roll, height, fov, env, features, vehicles) {
  const f = h / (2 * Math.tan((fov * deg) / 2)),
    ca = Math.cos(yaw * deg),
    sa = Math.sin(yaw * deg),
    cp = Math.cos(pitch * deg),
    sp = Math.sin(pitch * deg),
    cr = Math.cos(roll * deg),
    sr = Math.sin(roll * deg);
  const project = ([x, y], z = 0) => {
    const a = x - eye[0],
      b = y - eye[1],
      right = a * ca + b * sa,
      along = a * sa - b * ca;
    const vertical = (z - height) * cp - along * sp,
      depth = along * cp + (z - height) * sp;
    if (depth <= 0.25) return null;
    return [
      w / 2 + (f * (right * cr + vertical * sr)) / depth,
      h / 2 - (f * (vertical * cr - right * sr)) / depth,
      depth,
    ];
  };
  const frame = new Uint8ClampedArray(w * h * 4),
    cover = new Float32Array(w * h);
  cover.fill(1000);
  for (let i = 0; i < w * h; i++) {
    const x = i % w,
      y = (i / w) | 0;
    const v = y < h / 2 + f * Math.tan(pitch * deg) ? 73 : 64 + rand() * 17 + 6 * Math.sin(x * 0.061 + y * 0.08);
    frame[4 * i] = v;
    frame[4 * i + 1] = v;
    frame[4 * i + 2] = v + 6;
    frame[4 * i + 3] = 255;
  }
  const pixel = (i, v) => {
    frame[4 * i] = frame[4 * i + 1] = frame[4 * i + 2] = v;
  };
  const line = (p, q) => {
    if (!p || !q) return;
    const n = Math.min(1500, Math.ceil(dist(p, q) * 1.2));
    for (let j = 0; j < n; j++) {
      const t = j / n,
        x = p[0] + (q[0] - p[0]) * t,
        y = p[1] + (q[1] - p[1]) * t;
      if (x < -5 || x > w + 5 || y < 0 || y >= h) continue;
      const r = Math.min(6, Math.max(0.55, f * 0.052 * ((1 - t) / p[2] + t / q[2])));
      for (let k = Math.max(0, Math.floor(y - r)); k <= Math.min(h - 1, y + r); k++)
        for (let m = Math.max(0, Math.floor(x - r)); m <= Math.min(w - 1, x + r); m++) {
          if ((m + 0.5 - x) ** 2 + (k + 0.5 - y) ** 2 > r * r) continue;
          const i = k * w + m;
          pixel(i, Math.max(frame[4 * i], 68 + env.paint * (0.65 + rand() * 0.35)));
        }
    }
  };
  const walls = [];
  for (const [a, b, kind] of features.edges) {
    if (kind === "wall") {
      walls.push([a, b, 5, 94]);
      continue;
    }
    if (rand() < 0.09) continue;
    // Many lots omit the short stroke across the front of a bay.
    if (dist(a, b) < 4 && rand() < 0.6) continue;
    line(project(a), project(b));
  }
  for (const [center, height, tone] of vehicles) {
    const [x, y] = center;
    const corners = [
      [x - 0.96, y - 2.15],
      [x + 0.96, y - 2.15],
      [x + 0.96, y + 2.15],
      [x - 0.96, y + 2.15],
    ];
    corners.forEach((p, i) => walls.push([p, corners[(i + 1) % 4], height, tone]));
  }
  // Rasterize upright surfaces as vertical strips. Record a depth mask for
  // visible reference points only. The algorithm receives no depth data.
  for (const [a, b, z, tone] of walls) {
    const n = Math.ceil(dist(a, b) * 85);
    for (let j = 0; j <= n; j++) {
      const p = [a[0] + ((b[0] - a[0]) * j) / n, a[1] + ((b[1] - a[1]) * j) / n];
      const q = project(p),
        top = project(p, z);
      if (!q || !top || q[0] < -12 || q[0] > w + 12) continue;
      for (let k = Math.max(0, Math.floor(top[1])); k <= Math.min(h - 1, q[1]); k++) {
        const x = Math.round(top[0] + ((q[0] - top[0]) * (k - top[1])) / (q[1] - top[1]));
        if (x < 0 || x >= w) continue;
        const i = k * w + x;
        if (cover[i] < q[2]) continue;
        cover[i] = q[2];
        pixel(i, Math.abs(k - top[1]) < 2 ? 154 : tone);
      }
    }
  }
  const visible = features.points.flatMap(({ p, kind }) => {
    const q = project(p);
    if (!q || q[0] < 5 || q[0] >= w - 5 || q[1] < h * 0.27 || q[1] >= h * 0.9 || q[2] > 11.8) return [];
    if (cover[(q[1] | 0) * w + (q[0] | 0)] < q[2] - 0.45) return [];
    if (kind === "stripe" && frame[((q[1] | 0) * w + (q[0] | 0)) * 4] < 100) return [];
    return [{ p, kind, q }];
  });
  return { image: { data: frame, width: w, height: h }, visible };
}
function measure(origin, truePos, bias, correction) {
  const { pos: estimate, pose } = corrected(origin, { heading: bias }, correction);
  const offset = pose.heading;
  const bearing = Math.abs(angle(bearingToCar(estimate) - offset - bearingToCar(truePos)));
  const range = Math.hypot(truePos.x, truePos.y),
    est = Math.hypot(estimate.x, estimate.y);
  const error = Math.hypot(est * Math.sin(bearing * deg), est * Math.cos(bearing * deg) - range);
  const hidden = aim(estimate, { heading: 0, accuracy: 0 }).near;
  const azimuth = (bearingToCar(estimate) - offset) * deg;
  return { error, bearing, hidden, dx: est * Math.sin(azimuth), dy: -est * Math.cos(azimuth) };
}
const sights = [];
const records = [],
  buildings = [];
const byId = new Map();
for (const [i, s] of lot.stalls.entries()) {
  const list = byId.get(s.row) || [];
  list.push(i);
  byId.set(s.row, list);
}
for (let rep = 0; rep < reps; rep++)
  for (const env of environments)
    for (const [index, stall] of lot.stalls.entries()) {
      const row = byId.get(stall.row),
        ix = row.indexOf(index),
        other = lot.stalls.flatMap((s, i) => (s.row[0] !== stall.row[0] ? [i] : []));
      const shift = ix < row.length / 2 ? 1 : -1;
      for (const [type, at] of [
        ["near", index],
        ["along", row[ix + shift * (4 + Math.floor(rand() * 8))]],
        ["across", other[Math.floor(rand() * other.length)]],
        ["wall", index],
      ]) {
        const ref = lot.stalls[at],
          side = Math.sign(ref.front.y - ref.centroid.y);
        const eye =
          type === "wall"
            ? [50.1 + (rand() - 0.5) * 0.9, 43.55 + rand() * 0.7]
            : [ref.front.x + (rand() - 0.5) * 1.9, ref.front.y + side * (2.95 + rand() * 1.6)];
        const yaw = type === "wall" ? 180 + noise() * 4 : (side === 1 ? 0 : 180) + noise() * 7,
          pitch = -17 + noise() * 3,
          roll = noise() * 2;
        const height = 1.51 + noise() * 0.09,
          fov = 67 + noise() * 3.5;
        const bias = env.compass * noise(),
          tilt = env.tilt * noise();
        const gps = { x: eye[0] + env.gps * noise(), y: eye[1] + env.gps * noise(), accuracy: env.gps * 2 };
        const raw = { heading: angle(yaw + bias), pitch: pitch + tilt, roll: roll + env.tilt * 0.5 * noise() };
        const features = localFeatures(layout, { x: eye[0], y: eye[1] });
        const vehicles = lot.stalls.flatMap((s, i) => {
          if (dist(xy(s.centroid), eye) > 19 || (i !== index && rand() > env.load)) return [];
          return [
            [
              [s.centroid.x + noise() * 0.13, s.centroid.y + noise() * 0.18],
              1.35 + 0.52 * rand(),
              35 + rand() * 157,
            ],
          ];
        });
        const session = alignmentSession();
        let view;
        for (let i = 0; i < 2; i++) {
          const jitter = i ? noise() * 0.4 : 0;
          const data = scene(eye, yaw + jitter, pitch, roll, height, fov, env, features, vehicles);
          if (!i) view = data;
          const fix = matchPaint(data.image, aspect, gps, { ...raw, heading: raw.heading + jitter }, layout);
          session.observe(fix, gps, 500 * i);
        }
        const automatic = session.active(gps, 600);
        // Guided scenario assumes a user who can identify two visible landmarks.
        // Simulate finger placement error and reject pairs outside the selectable map.
        const ray = groundRay(w, h, aspect, raw);
        const eligible = localFeatures(layout, gps).points.filter((m) => nearbyMap(gps, raw).selectable(m.p));
        let pair = [],
          span = 0;
        for (const a of view.visible)
          for (const b of view.visible) {
            const d = dist(a.p, b.p);
            if (
              d > span &&
              d >= 2.4 &&
              dist(a.q, b.q) > w * 0.23 &&
              [a, b].every((e) => eligible.some((m) => dist(e.p, m.p) < 0.05))
            ) {
              span = d;
              pair = [a, b];
            }
          }
        const matches = pair.map(({ p, q }) => ({
          map: p,
          ray: ray([q[0] + noise() * 1.6, q[1] + noise() * 1.6]),
        }));
        const manual = fitCorners(matches, gps, raw);
        const target = xy(stall.centroid);
        const truePos = { x: eye[0] - target[0] + noise() * 0.25, y: eye[1] - target[1] + noise() * 0.25 };
        const direction = bias + noise() * env.shake;
        const score = (correction) =>
          measure(
            { ...gps, x: gps.x - target[0], y: gps.y - target[1] },
            truePos,
            direction,
            correction?.source === "corners"
              ? { ...correction, x: correction.x - target[0], y: correction.y - target[1] }
              : correction,
          );
        const base = score(null),
          auto = score(automatic),
          guided = score(manual || automatic);
        if (process.argv[5]) {
          const grade = (r) => (r.hidden ? "hidden" : classify(lot, stall, eye[0] + r.dx, eye[1] + r.dy));
          sights.push(
            evaluateSights(
              lot,
              layout,
              env,
              {
                index,
                rep,
                type,
                eye,
                height,
                fov,
                first: raw.heading,
                bias,
                tilt,
                direction,
                gps,
                vehicles,
                base: grade(base),
                auto: grade(auto),
                guided: grade(guided),
              },
              (sights.length + 1) * 2654435761 + seed,
            ),
          );
        }
        // Stress test for a consistent one-bay correspondence error. No random changes to the main run.
        let confused = false,
          accepted = false;
        if (manual && pair.every((m) => m.kind === "stripe")) {
          const alternatives = eligible.filter(
            (m) => m.kind === "stripe" && dist(m.p, pair[0].p) > 2 && dist(m.p, pair[0].p) < 4,
          );
          for (const m of alternatives) {
            const other = eligible.find(
              (z) =>
                z.kind === "stripe" &&
                dist(
                  [z.p[0] - m.p[0], z.p[1] - m.p[1]],
                  [pair[1].p[0] - pair[0].p[0], pair[1].p[1] - pair[0].p[1]],
                ) < 0.22,
            );
            if (!other) continue;
            confused = true;
            accepted = !!fitCorners(
              [
                { ...matches[0], map: m.p },
                { ...matches[1], map: other.p },
              ],
              gps,
              raw,
            );
            break;
          }
        }
        (type === "wall" ? buildings : records).push({
          id: stall.label,
          row: stall.row,
          type,
          condition: env.name,
          rep,
          confused,
          accepted,
          range: Math.hypot(truePos.x, truePos.y),
          base,
          auto,
          guided,
          paint: !!automatic,
          pair: !!pair.length,
          manual: !!manual,
          wall: !!manual && pair.some((p) => p.kind === "wall"),
          heading: bias,
          corrected: bias + (automatic?.yaw || 0),
        });
      }
    }
function summarize(items) {
  const n = items.length;
  const pct = (f) => +((100 * items.filter(f).length) / n).toFixed(1);
  const result = {
    n,
    shiftedPairs: items.filter((r) => r.confused).length,
    shiftedAccepted: items.filter((r) => r.accepted).length,
    paint: pct((r) => r.paint),
    pair: pct((r) => r.pair),
    manual: pct((r) => r.manual),
    wall: items.filter((r) => r.wall).length,
  };
  for (const kind of ["base", "auto", "guided"]) {
    const rows = items.map((r) => r[kind]),
      sorted = rows.map((r) => r.error).sort((a, b) => a - b);
    const p = (q) => +sorted[Math.ceil(q * n) - 1].toFixed(2);
    result[kind] = {
      median: p(0.5),
      p90: p(0.9),
      bearing5: pct((r) => !r[kind].hidden && r[kind].bearing <= 5),
      bearing10: pct((r) => !r[kind].hidden && r[kind].bearing <= 10),
      within1_5: pct((r) => !r[kind].hidden && r[kind].error <= 1.5),
      hidden: pct((r) => r[kind].hidden),
      worseBy2: pct((r) => r[kind].error > r.base.error + 2),
    };
  }
  return result;
}
const report = {
  seed,
  reps,
  stalls: lot.stalls.length,
  conditions: environments,
  all: summarize(records),
  buildingCheck: summarize(buildings),
};
for (const key of ["condition", "type", "row", "paint", "manual"])
  report[key] = Object.fromEntries(
    [...new Set(records.map((r) => r[key]))].map((v) => [v, summarize(records.filter((r) => r[key] === v))]),
  );
console.log(JSON.stringify(report, null, 2));
if (process.argv[4])
  writeFileSync(
    process.argv[4],
    [
      "space,row,scenario,condition,repeat,range_m,paint,manual,uses_building,gps_m,paint_m,guided_m,gps_angle,paint_angle,guided_angle,gps_hidden,guided_hidden,shifted_pair,shifted_accepted",
      ...records
        .concat(buildings)
        .map((r) =>
          [
            r.id,
            r.row,
            r.type,
            r.condition,
            r.rep,
            r.range.toFixed(2),
            +r.paint,
            +r.manual,
            +r.wall,
            ...[r.base, r.auto, r.guided].map((v) => v.error.toFixed(3)),
            ...[r.base, r.auto, r.guided].map((v) => v.bearing.toFixed(3)),
            +r.base.hidden,
            +r.guided.hidden,
            +r.confused,
            +r.accepted,
          ].join(","),
        ),
    ].join("\n") + "\n",
  );

if (sights.length)
  writeFileSync(
    process.argv[5],
    [Object.keys(sights[0]).join(","), ...sights.map((r) => Object.values(r).join(","))].join("\n") + "\n",
  );
