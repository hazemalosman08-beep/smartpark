// Fixing found spaces by tapping the picture (the aerial upload's tools).
// Points and spaces are in % of the picture. Each returns { stalls, note } or null.
const centreOf = (poly) => ({ x: poly.reduce((a, p) => a + p.x, 0) / poly.length, y: poly.reduce((a, p) => a + p.y, 0) / poly.length });
export function inPoly(p, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}
const tapped = (stalls, p) => [...stalls].reverse().find((s) => inPoly(p, s.poly)) || null;
const uid = () => Math.random().toString(36).slice(2, 7);
/** Remove the space under p. */
export function removeSpaceAt(stalls, p) {
  const hit = tapped(stalls, p);
  return hit ? { stalls: stalls.filter((s) => s !== hit), note: `Removed space ${hit.label || ""}.` } : null;
}
/** Remove the whole row of the space under p. */
export function removeRowAt(stalls, p) {
  const hit = tapped(stalls, p);
  if (!hit) return null;
  const same = hit.row ? stalls.filter((s) => s.row === hit.row) : [hit];
  return { stalls: stalls.filter((s) => !same.includes(s)), note: `Removed row ${hit.row || ""} (${same.length} space${same.length === 1 ? "" : "s"}).` };
}
/** One space at p, shaped and turned like the nearest space (on an empty picture: a default size). */
export function addSpaceAt(stalls, p, aspect = 1.5) {
  if (tapped(stalls, p)) return null;
  const near = stalls.map((s) => ({ s, d: Math.hypot(centreOf(s.poly).x - p.x, (centreOf(s.poly).y - p.y) / aspect) })).sort((a, b) => a.d - b.d)[0]?.s;
  let poly;
  if (near) {
    const c = centreOf(near.poly);
    poly = near.poly.map((q) => ({ x: Math.round((q.x - c.x + p.x) * 100) / 100, y: Math.round((q.y - c.y + p.y) * 100) / 100 }));
  } else {
    const w = 3, d = 6;
    poly = [{ x: p.x - w / 2, y: p.y - d / 2 }, { x: p.x + w / 2, y: p.y - d / 2 }, { x: p.x + w / 2, y: p.y + d / 2 }, { x: p.x - w / 2, y: p.y + d / 2 }];
  }
  // It must not sit on another space.
  if (stalls.some((s) => inPoly(centreOf(s.poly), poly))) return null;
  const row = near?.row || "X";
  const index = 1 + Math.max(0, ...stalls.filter((s) => s.row === row).map((s) => s.index || 0));
  const st = { id: `${row}${index}-${uid()}`, row, index, label: `${row}${index}`, poly, auto: false };
  return { stalls: [...stalls, st], note: `Added space ${st.label}.` };
}
