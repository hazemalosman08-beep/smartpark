export const CAR = { length: 4.6, width: 1.85 };

// Fit the sedan's footprint (including bevels) inside each painted edge.
// Keep its proportions, with a small margin. Never resize the bay or a moving track.
export function parkedScale(stall, unit = 1) {
  if (!stall?.poly?.length || !stall.centroid || !Number.isFinite(stall.heading)) return 1;
  const c = Math.cos(stall.heading), s = Math.sin(stall.heading);
  let scale = 1;
  for (let i = 0; i < stall.poly.length; i++) {
    const a = stall.poly[i], b = stall.poly[(i + 1) % stall.poly.length];
    const nx = a.y - b.y, ny = b.x - a.x;
    const clearance = Math.abs(nx * (a.x - stall.centroid.x) + ny * (a.y - stall.centroid.y)) * unit;
    const reach = (CAR.length/2 + 0.05) * Math.abs(nx*c + ny*s) + CAR.width/2 * Math.abs(ny*c - nx*s);
    if (reach > 0) scale = Math.min(scale, 0.95 * clearance / reach);
  }
  return scale > 0 ? scale : 1;
}
