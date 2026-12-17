// Camera-space projections in pixels relative to the optical centre at 1x.
// Fit the car and the target label in the part of the screen between the
// instruction and trip sheet. Pull back immediately, ease back in on turns.
export function driveFrame(w, h, top, bottom, car, pin, lastZoom = 1, dt = 1, upcoming = []) {
  const room = Math.max(60, h - top - bottom);
  const t = top + Math.min(30, room * 0.16);
  const b = top + room - Math.min(56, room * 0.19);
  const pad = Math.min(60, w * 0.18);
  const points = [car, ...upcoming];
  if (pin) points.push(pin);
  let left = Math.min(...points.map(p => p.x)), right = Math.max(...points.map(p => p.x));
  let low = Math.min(...points.map(p => p.y)), high = Math.max(...points.map(p => p.y));
  let scale = Math.min(1, room / (h * 0.57),
    (w - 2*pad) / Math.max(1, right - left),
    (b - t) / Math.max(1, high - low));
  // A point far behind the car must not turn the drive into a distant overview.
  if (scale < 0.32) {
    left = right = car.x;
    low = high = car.y;
    scale = Math.min(1, room / (h * 0.57));
  }
  const zoom = Math.min(scale, lastZoom + dt * 0.48);
  const clamp = (v, lo, hi) => Math.max(lo, Math.min(v, hi));
  const x = clamp(w/2, pad - zoom*left, w - pad - zoom*right);
  const y = clamp(top + room*0.72 - car.y*zoom, t - zoom*low, b - zoom*high);
  return { x: w/2 - x, y: h/2 - y, zoom };
}
