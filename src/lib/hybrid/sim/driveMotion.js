// How a car really moves along a lane route: corners rounded into arcs, and a
// speed that eases off for bends and stops smoothly in the space. Used by the
// drive-in comparison (/drive) so the view from the seat does not snap.
// Metres and seconds; any 2D frame (x, y).

/** Round each corner of a polyline into an arc of up to `radius` m (fewer where segments are short). */
export function smoothPath(points, { radius = 5, step = 0.6 } = {}) {
  const pts = points.filter((p, i) => i === 0 || Math.hypot(p.x - points[i - 1].x, p.y - points[i - 1].y) > 1e-6);
  if (pts.length < 3) return pts.map((p) => ({ x: p.x, y: p.y }));
  const out = [{ x: pts[0].x, y: pts[0].y }];
  for (let i = 1; i < pts.length - 1; i += 1) {
    const a = pts[i - 1], b = pts[i], c = pts[i + 1];
    const l1 = Math.hypot(b.x - a.x, b.y - a.y), l2 = Math.hypot(c.x - b.x, c.y - b.y);
    const u = { x: (b.x - a.x) / l1, y: (b.y - a.y) / l1 }, v = { x: (c.x - b.x) / l2, y: (c.y - b.y) / l2 };
    const turn = Math.atan2(u.x * v.y - u.y * v.x, u.x * v.x + u.y * v.y);
    if (Math.abs(turn) < 1e-3) { out.push({ x: b.x, y: b.y }); continue; }
    // tangent length for this radius, limited to half of each segment
    let r = radius, t = r * Math.tan(Math.abs(turn) / 2);
    const tMax = Math.min(l1, l2) * 0.5;
    if (t > tMax) { t = tMax; r = t / Math.tan(Math.abs(turn) / 2); }
    const p0 = { x: b.x - u.x * t, y: b.y - u.y * t };
    const side = Math.sign(turn); // +1: turning towards +90 degrees of the heading
    const n = { x: -u.y * side, y: u.x * side };
    const ctr = { x: p0.x + n.x * r, y: p0.y + n.y * r };
    const a0 = Math.atan2(p0.y - ctr.y, p0.x - ctr.x);
    const k = Math.max(2, Math.ceil((Math.abs(turn) * r) / step));
    for (let j = 0; j <= k; j += 1) {
      const ang = a0 + (turn * j) / k;
      out.push({ x: ctr.x + Math.cos(ang) * r, y: ctr.y + Math.sin(ang) * r });
    }
  }
  const last = pts[pts.length - 1];
  out.push({ x: last.x, y: last.y });
  return out;
}

/**
 * A speed profile along a path: at most vMax, at most sqrt(aLat / curvature)
 * in bends, gentle acceleration and braking, slow points (e.g. a gate) and a
 * stop at the end. Returns { s: [m], t: [s], v: [m/s], x, y, h, duration }.
 * slow: [{ at (m along the path), v (m/s) }].
 */
export function speedProfile(path, { vMax = 4, vStart = vMax, aLat = 1.2, accel = 0.9, brake = 1.2, slow = [], ds = 0.25 } = {}) {
  // resample the path every ds metres
  const s = [0], x = [path[0].x], y = [path[0].y];
  let acc = 0, next = ds;
  for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1], b = path[i];
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    for (; next < acc + l; next += ds) {
      const k = (next - acc) / l;
      s.push(next); x.push(a.x + (b.x - a.x) * k); y.push(a.y + (b.y - a.y) * k);
    }
    acc += l;
  }
  s.push(acc); x.push(path[path.length - 1].x); y.push(path[path.length - 1].y);
  const n = s.length;
  // heading (smoothed over ~1.5 m so the camera does not shake on the sample points)
  const h = new Array(n);
  const w = Math.max(1, Math.round(0.75 / ds));
  for (let i = 0; i < n; i += 1) {
    const i0 = Math.max(0, i - w), i1 = Math.min(n - 1, i + w);
    h[i] = Math.atan2(y[i1] - y[i0], x[i1] - x[i0]);
  }
  // speed limits: bends, slow points, the stop
  const lim = new Array(n).fill(vMax);
  for (let i = 1; i < n - 1; i += 1) {
    let dh = h[i + 1] - h[i - 1];
    dh = Math.atan2(Math.sin(dh), Math.cos(dh));
    const curv = Math.abs(dh) / Math.max(1e-6, s[i + 1] - s[i - 1]);
    if (curv > 1e-4) lim[i] = Math.min(lim[i], Math.sqrt(aLat / curv));
  }
  for (const p of slow) for (let i = 0; i < n; i += 1) if (Math.abs(s[i] - p.at) < 1.5) lim[i] = Math.min(lim[i], p.v);
  lim[0] = Math.min(lim[0], vStart);
  lim[n - 1] = 0;
  const v = lim.slice();
  for (let i = 1; i < n; i += 1) v[i] = Math.min(v[i], Math.sqrt(v[i - 1] ** 2 + 2 * accel * (s[i] - s[i - 1])));
  for (let i = n - 2; i >= 0; i -= 1) v[i] = Math.min(v[i], Math.sqrt(v[i + 1] ** 2 + 2 * brake * (s[i + 1] - s[i])));
  // time at each sample
  const t = new Array(n).fill(0);
  for (let i = 1; i < n; i += 1) t[i] = t[i - 1] + (s[i] - s[i - 1]) / Math.max(0.15, (v[i] + v[i - 1]) / 2);
  return { s, t, v, x, y, h, duration: t[n - 1] };
}

/** Where the car is at time `time` (s from the start of the profile). */
export function poseAt(prof, time) {
  const { s, t, v, x, y, h } = prof;
  const n = t.length;
  if (time <= 0) return { x: x[0], y: y[0], heading: h[0], v: v[0], s: 0, done: false };
  if (time >= t[n - 1]) return { x: x[n - 1], y: y[n - 1], heading: h[n - 1], v: 0, s: s[n - 1], done: true };
  let lo = 0, hi = n - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (t[mid] <= time) lo = mid; else hi = mid; }
  const k = (time - t[lo]) / Math.max(1e-9, t[hi] - t[lo]);
  let dh = h[hi] - h[lo];
  dh = Math.atan2(Math.sin(dh), Math.cos(dh));
  return { x: x[lo] + (x[hi] - x[lo]) * k, y: y[lo] + (y[hi] - y[lo]) * k, heading: h[lo] + dh * k, v: v[lo] + (v[hi] - v[lo]) * k, s: s[lo] + (s[hi] - s[lo]) * k, done: false };
}

/** Time (s) at which the car reaches distance d along the profile. */
export function timeAt(prof, d) {
  const { s, t } = prof;
  if (d <= 0) return 0;
  if (d >= s[s.length - 1]) return t[t.length - 1];
  let lo = 0, hi = s.length - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (s[mid] <= d) lo = mid; else hi = mid; }
  return t[lo] + ((d - s[lo]) / Math.max(1e-9, s[hi] - s[lo])) * (t[hi] - t[lo]);
}

/**
 * The next turn on a lane route (its corners, not the rounded path) after
 * distance d: { dir: "left"|"right", in: metres, last: is it the turn into the space }.
 * Directions are for a frame with x east and y south (screen-like), so a positive
 * cross product is a right turn.
 */
export function nextTurn(corners, d) {
  let acc = 0;
  for (let i = 1; i < corners.length - 1; i += 1) {
    const a = corners[i - 1], b = corners[i], c = corners[i + 1];
    acc += Math.hypot(b.x - a.x, b.y - a.y);
    const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
    const dot = (b.x - a.x) * (c.x - b.x) + (b.y - a.y) * (c.y - b.y);
    if (Math.abs(cross) < 1e-6 && dot > 0) continue; // straight on
    if (acc > d + 0.5) return { dir: cross > 0 ? "right" : "left", in: acc - d, last: i === corners.length - 2 };
  }
  return null;
}
