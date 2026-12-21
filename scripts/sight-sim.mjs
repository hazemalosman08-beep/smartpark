// A separate random stream keeps the original camera trials unmodified.
// Synthetic driver turns in place, centres visible mapped paint/wall ends,
// and picks matching features. This is an assisted test, not detection.
import { differentDirection, fitSights, sightMap } from "../src/lib/landmarkFix.js";
import { localFeatures, corrected } from "../src/lib/visualCalibration.js";
import { angle, aim, bearingToCar, radians as R } from "../src/lib/finder.js";
import { pointInPolygon } from "../src/lib/vision/geometry.js";
const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
function blocked(eye, p, vehicles, edges) {
  const dx = p[0] - eye[0],
    dy = p[1] - eye[1];
  if (
    vehicles.some(([[x, y]]) => {
      const ax = (x - 0.96 - eye[0]) / dx,
        bx = (x + 0.96 - eye[0]) / dx,
        ay = (y - 2.15 - eye[1]) / dy,
        by = (y + 2.15 - eye[1]) / dy;
      return Math.max(0.16, Math.min(ax, bx), Math.min(ay, by)) < Math.min(1, Math.max(ax, bx), Math.max(ay, by));
    })
  )
    return true;
  for (const [[x, y], [u, v], kind] of edges) {
    if (kind !== "wall") continue;
    const det = dx * (v - y) - dy * (u - x);
    if (!det) continue;
    const t = ((x - eye[0]) * (v - y) - (y - eye[1]) * (u - x)) / det;
    const s = ((x - eye[0]) * dy - (y - eye[1]) * dx) / det;
    if (t > 0 && t < 0.999 && s >= 0 && s <= 1) return true;
  }
  return false;
}
export function evaluateSights(lot, layout, env, sample, seed, limit = 5) {
  const { index, rep, type, eye, height, first, bias, tilt, direction, gps, vehicles, base, auto, guided } =
    sample;
  const condition = env.name;
  let seq = seed >>> 0;
  const rand = () => {
    seq = (Math.imul(1664525, seq) + 1013904223) >>> 0;
    return seq / 4294967296;
  };
  const noise = () => Math.sqrt(-2 * Math.log(1 - rand())) * Math.cos(rand() * Math.PI * 2);
  const { points, edges } = localFeatures(layout, gps);
  const drift = env.shake;
  const focal = 160 / Math.tan((sample.fov * R) / 2);
  const origin = 360 * rand();
  const available = [];
  for (const { p, kind } of points) {
    const r = dist(p, eye);
    if (r < 2 || r > 11.8 || blocked(eye, p, vehicles, edges)) continue;
    if (kind === "stripe" && rand() < (env.paint < 70 ? 0.32 : 0.12)) continue;
    const bearing = Math.atan2(p[0] - eye[0], eye[1] - p[1]) / R;
    const az = bearing + Math.atan((1.6 * noise()) / focal) / R;
    const pitch = -Math.atan2(height, r) / R + tilt + Math.atan((1.6 * noise()) / focal) / R;
    const heading = angle(az + bias + drift * noise() * 0.45);
    const relative = angle(az + origin + noise() * 0.18 * drift);
    if (!sightMap(gps, { heading }).selectable(p) || pitch >= -2 || pitch < -55) continue;
    available.push({ map: p, pitch, heading, relative });
  }
  // Start facing the row. Turn to spread subsequent sight lines. Prioritise
  // middle distance, using only the measured angles for this choice.
  const picks = [];
  while (picks.length < limit && available.length) {
    const quality = (a) =>
      (picks.length
        ? Math.min(...picks.map((b) => Math.abs(angle(a.heading - b.heading))))
        : -Math.abs(angle(a.heading - first))) -
      0.65 * Math.abs(a.pitch + 14);
    available.sort((a, b) => quality(b) - quality(a));
    const next = available.shift();
    if (differentDirection(picks, next) && picks.every((p) => dist(p.map, next.map) >= 1)) picks.push(next);
  }
  const stall = lot.stalls[index];
  // Error in the relative reading from last sight to final view. Compass
  // bias and original post-turn shake remain present in every scenario.
  const finalDrift = drift * 0.2 * noise();
  function score(obs, scale = 1) {
    const fix = fitSights(obs, gps);
    if (!fix) return { hit: "hidden", used: false };
    const { pos, pose } = corrected(
      gps,
      { heading: direction, relative: origin + finalDrift * scale, pitch: 0 },
      fix,
    );
    if (!pos.visuallyLocated) return { hit: "hidden", used: false };
    const est = { ...pos, x: pos.x - stall.centroid.x, y: pos.y - stall.centroid.y };
    const { distance, near } = aim(est, pose);
    const azimuth = R * (bearingToCar(est) - pose.heading);
    const hit = near
      ? "hidden"
      : classify(lot, stall, eye[0] + distance * Math.sin(azimuth), eye[1] - distance * Math.cos(azimuth));
    return { hit, used: true };
  }
  const res = score(picks);
  const compass = score(picks.map(({ map, heading, pitch }) => ({ map, heading, pitch })));
  const stress = score(
    picks.map((p) => ({
      ...p,
      relative: angle(p.relative + noise() * drift * 0.55),
      heading: angle(p.heading + noise() * drift * 0.9),
    })),
    4,
  );
  const confused = score(
    picks.map((p) => {
      const other = points
        .filter((q) => dist(q.p, p.map) > 1.8 && dist(q.p, p.map) < 4.5)
        .sort((a, b) => dist(a.p, p.map) - dist(b.p, p.map));
      return other.length && rand() < 0.1 ? { ...p, map: other[0].p } : p;
    }),
  );
  // Additional perturbations beyond the matched run, in metres. A shared
  // map offset, local paint errors, phone sway while turning, occasional
  // wrong correspondence and worse drift. Compass-only is graded separately.
  const shift = [noise() * 0.3, noise() * 0.3];
  const moved = picks.map((p) => {
    const other = points
      .filter((q) => dist(q.p, p.map) > 1.8 && dist(q.p, p.map) < 4.5)
      .sort((a, b) => dist(a.p, p.map) - dist(b.p, p.map));
    const ref = other.length && rand() < 0.03 ? other[0].p : p.map;
    return {
      ...p,
      map: ref.map((x, i) => x + shift[i] + noise() * 0.1 + noise() * 0.055),
      relative: angle(p.relative + noise() * 0.2),
    };
  });
  const adverse = score(moved, 1.5);
  return {
    space: stall.label,
    row: stall.row,
    type,
    condition,
    rep,
    n: picks.length,
    base,
    auto,
    guided,
    compass: compass.hit,
    relative: res.hit,
    used: +res.used,
    stress: stress.hit,
    confused: confused.hit,
    adverse: adverse.hit,
  };
}

export function classify(lot, stall, x, y) {
  const row = lot.stalls.filter((s) => s.row === stall.row);
  const ix = row.indexOf(stall);

  for (const n of [ix, ix - 1, ix + 1]) {
    if (row[n] && pointInPolygon({ x, y }, row[n].poly)) return n === ix ? "exact" : "adjacent";
  }
  return "outside";
}
