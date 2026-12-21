// Bearing resection for Find my car. All coordinates are metres east/south.
// Only the driver identifies landmarks. The fitter never sees the target bay.
import { angle, radians as R, cameraPose } from "./finder.js";

const d = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
export function relativeReading(e) {
  // Never treat a second copy of magnetic north as an independent reference.
  if (e.type !== "deviceorientation" || e.absolute !== false || !Number.isFinite(e.alpha)) return null;
  const { alpha, beta, gamma } = e;
  return cameraPose({ alpha, beta, gamma }, true)?.heading ?? null;
}
export function referenceHeading(view, fix) {
  if (fix?.source !== "sights" || fix.reference == null) return view.heading;
  if (!Number.isFinite(view.relative)) return null;
  const tracked = angle(view.relative + fix.reference);
  return Math.abs(angle(tracked - view.heading)) < 25 ? tracked : null;
}
export function differentDirection(points, view) {
  return points.every((p) => Math.abs(angle(p.heading - view.heading)) >= 8);
}
export function sightMap(pos, view) {
  const a = view.heading * R,
    c = Math.cos(a),
    s = Math.sin(a);
  const map = ([x, y]) => [
    180 + 9 * ((x - pos.x) * c + (y - pos.y) * s),
    207 - 9 * ((x - pos.x) * s - (y - pos.y) * c),
  ];
  const selectable = (p) => {
    const [x, y] = map(p);
    return x >= 9 && x <= 351 && y >= 9 && y <= 306;
  };
  return { map, selectable };
}
// Minimize reprojection error, not the disparity of reconstructed ground
// points. Tilt bias has a shared nuisance parameter. Short baselines constrain
// position, long baselines constrain heading. No focal length is required
// since all observations are taken at the exact centre of the live view.
function step(M) {
  for (let k = 0; k < 4; k++) {
    const row = M[k],
      p = row[k];
    if (!(p > 1e-10)) return null;
    for (let j = k; j < 5; j++) row[j] /= p;
    for (let i = 0; i < 4; i++)
      if (i !== k) {
        const a = M[i][k];
        for (let j = k; j < 5; j++) M[i][j] -= a * row[j];
      }
  }
  return M.map((r) => r[4]);
}
function solve(points, gps) {
  const n = points.length;
  const start = points[0],
    relative = points.every((p) => Number.isFinite(p.relative));
  const reference = relative ? angle(start.heading - start.relative) : null;
  const observations = points.map((p) => ({ ...p, h: referenceHeading(p, { source: "sights", reference }) }));
  if (observations.some((p) => p.h === null)) return null;
  let spread = 0,
    x = 0,
    y = 0;
  for (const { h, pitch, map } of observations) {
    for (const p of observations) spread = Math.max(spread, Math.abs(angle(h - p.h)));
    const range = Math.min(15, -1.5 / Math.tan(pitch * R));
    x += (map[0] - Math.sin(h * R) * range) / n;
    y += (map[1] + Math.cos(h * R) * range) / n;
  }
  if (spread < 55) return null;
  let yaw = 0,
    tilt = 0,
    worst = 0;
  for (let k = 0; k < 12; k++) {
    const M = Array.from({ length: 4 }, () => new Float64Array(5));
    const add = (error, sigma, J) => {
      for (let i = 0; i < 4; i++) {
        const weight = J[i] / (sigma * sigma);
        M[i][4] -= weight * error;
        for (let j = 0; j < 4; j++) M[i][j] += weight * J[j];
      }
    };
    add(x - gps.x, gps.accuracy / 2, [1, 0, 0, 0]);
    add(y - gps.y, gps.accuracy / 2, [0, 1, 0, 0]);
    add(yaw, 18 * R, [0, 0, 1, 0]);
    add(tilt, 2 * R, [0, 0, 0, 1]);
    worst = 0;
    for (const { map, h, pitch } of observations) {
      const a = map[0] - x,
        b = map[1] - y,
        r2 = a * a + b * b,
        r = Math.sqrt(r2);
      if (r < 0.35) return null;
      const az = R * angle(Math.atan2(a, -b) / R - h - yaw / R);
      const el = -Math.atan2(1.5, r) - pitch * R - tilt;
      const t = -1.5 / (r * (r2 + 2.25));
      add(az, Math.hypot(0.55 * R, 0.055 / r), [b / r2, -a / r2, -1, 0]);
      add(el, Math.hypot(0.8 * R, 0.1 / r), [a * t, b * t, 0, -1]);
      worst = Math.max(worst, Math.abs(az) / R, Math.abs(el) / R);
    }
    const v = step(M);
    if (!v) return null;
    x += v[0];
    y += v[1];
    yaw += v[2];
    tilt += v[3];
    if (Math.hypot(...v) < 1e-6) break;
  }
  if (
    !Number.isFinite(x + y + yaw + tilt) ||
    Math.abs(yaw) > 46 * R ||
    Math.abs(tilt) > 7 * R ||
    worst > 4.5 ||
    Math.hypot(x - gps.x, y - gps.y) > Math.max(4, 1.8 * gps.accuracy)
  )
    return null;
  return { source: "sights", reference, x, y, yaw: yaw / R, tilt: tilt / R, worst };
}

// Allow a single misidentified end if four independent observations still agree.
// Require a decisive improvement. Never try subsets to rescue invalid inputs.
export function fitSights(points, gps) {
  if (
    !(gps?.accuracy > 0 && gps.accuracy <= 12) ||
    ![gps.x, gps.y].every(Number.isFinite) ||
    !Array.isArray(points) ||
    points.length < 3 ||
    points.length > 5 ||
    points.some(
      (p, i) =>
        !p ||
        !Array.isArray(p.map) ||
        p.map.length !== 2 ||
        ![...p.map, p.heading, p.pitch].every(Number.isFinite) ||
        p.pitch >= -2 ||
        p.pitch < -55 ||
        d(p.map, [gps.x, gps.y]) > 26 ||
        points.slice(0, i).some((q) => d(p.map, q.map) < 1),
    )
  )
    return null;
  const full = solve(points, gps);
  if (points.length < 5 || full?.worst < 2.3) return full;
  const choices = points
    .map((_, i) => {
      const sub = solve(
        points.filter((_, j) => j !== i),
        gps,
      );
      return sub ? { ...sub, omitted: i } : null;
    })
    .filter(Boolean)
    .sort((a, b) => a.worst - b.worst);
  const best = choices[0];
  if (!best || best.worst > 2.6 || best.worst > (full?.worst ?? 6) * 0.65) return full;
  if (
    choices[1] &&
    choices[1].worst < best.worst * 1.4 &&
    Math.hypot(best.x - choices[1].x, best.y - choices[1].y) > 1
  )
    return full;
  return best;
}
