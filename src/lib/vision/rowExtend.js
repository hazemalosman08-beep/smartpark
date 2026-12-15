// Rows found in an aerial picture often stop a few spaces short of where the
// paint really ends (faint lines, a row's end in shadow, a parked car). This
// walks every row outwards, one space at a time, and keeps a space only when
// the picture shows its far divider: a thin line brighter than the pavement on
// both sides, about as strong as the row's own dividers. One divider hidden
// (by a car) is allowed when the next one is clearly there; those spaces are
// marked `inferred` for staff to check. Nothing is added outside the lot's
// outline or on top of another space.

const lumOf = ({ width, height, data }) => {
  const L = new Float32Array(width * height);
  for (let i = 0; i < L.length; i += 1) L[i] = data[i * 4] * 0.299 + data[i * 4 + 1] * 0.587 + data[i * 4 + 2] * 0.114;
  return L;
};
const inside = (p, poly) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
};
const centre = (poly) => ({ x: poly.reduce((t, q) => t + q.x, 0) / poly.length, y: poly.reduce((t, q) => t + q.y, 0) / poly.length });
const median = (a) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[s.length >> 1] : 0; };

/**
 * pixels: { width, height, data } RGBA (the picture the spaces are in %).
 * stalls: spaces in % ({ row, index, poly }); mask: the lot's outline in % (or null).
 * Returns the new spaces only ({ id, label, row, index, poly, auto, inferred? }).
 */
export function extendRows(pixels, stalls, { mask = null, maxPerEnd = 30 } = {}) {
  const { width: W, height: H } = pixels;
  const L = lumOf(pixels);
  const px = (p) => ({ x: (p.x / 100) * W, y: (p.y / 100) * H });
  const pc = (p) => ({ x: Math.round((p.x / W) * 10000) / 100, y: Math.round((p.y / H) * 10000) / 100 });
  const lum = (x, y) => {
    const i = Math.round(x), j = Math.round(y);
    return i < 0 || j < 0 || i >= W || j >= H ? 0 : L[j * W + i];
  };
  const outline = mask?.length >= 3 ? mask.map(px) : null;
  // How strongly the picture shows a painted divider from a to b: the line is
  // brighter than the pavement either side of it (2-4 px away along `side`).
  const divider = (a, b, side) => {
    const n = 14, vals = [];
    for (let k = 2; k <= n - 2; k += 1) {
      const t = k / n, x = a.x + (b.x - a.x) * t, y = a.y + (b.y - a.y) * t;
      let best = 0;
      for (const o of [-1, 0, 1]) { // the line may sit a pixel off
        const cx = x + side.x * o, cy = y + side.y * o;
        const v = lum(cx, cy) - Math.max(lum(cx + side.x * 3, cy + side.y * 3), lum(cx - side.x * 3, cy - side.y * 3));
        best = Math.max(best, v);
      }
      vals.push(Math.max(0, Math.min(30, best)));
    }
    return median(vals);
  };
  const all = stalls.map((s) => s.poly.map(px));
  const free = (poly) => {
    const c = centre(poly);
    if (poly.some((q) => q.x < 1 || q.y < 1 || q.x > W - 2 || q.y > H - 2)) return false;
    if (outline && !poly.every((q) => inside(q, outline))) return false;
    return !all.some((o) => inside(c, o) || inside(centre(o), poly));
  };

  const rows = new Map();
  stalls.forEach((s, i) => { if (s.poly?.length === 4) { if (!rows.has(s.row)) rows.set(s.row, []); rows.get(s.row).push({ s, p: all[i] }); } });
  const added = [];
  for (const [row, list] of rows) {
    if (list.length < 2) continue;
    // Along the row: the mean width vector (front-left -> front-right).
    const wv = list.reduce((t, { p }) => ({ x: t.x + (p[1].x - p[0].x) / list.length, y: t.y + (p[1].y - p[0].y) / list.length }), { x: 0, y: 0 });
    const wl = Math.hypot(wv.x, wv.y);
    if (wl < 4) continue;
    const side = { x: wv.x / wl, y: wv.y / wl };
    const along = (p) => centre(p).x * side.x + centre(p).y * side.y;
    list.sort((a, b) => along(a.p) - along(b.p));
    // The row's own dividers: how strong real paint is here.
    const ref = median(list.map(({ p }) => divider(p[0], p[3], side)));
    if (ref < 4) continue; // too faint to tell paint from pavement
    const need = Math.max(4, ref * 0.45);
    let nextIndex = Math.max(...list.map(({ s }) => s.index || 0)) + 1;
    for (const dir of [1, -1]) {
      let end = dir > 0 ? list[list.length - 1].p : list[0].p;
      for (let k = 0; k < maxPerEnd; k += 1) {
        const step = (poly, m) => poly.map((q) => ({ x: q.x + wv.x * dir * m, y: q.y + wv.y * dir * m }));
        // The new space's far divider: FR-BR going forwards, FL-BL going back.
        const far = (poly) => (dir > 0 ? divider(poly[1], poly[2], side) : divider(poly[0], poly[3], side));
        const one = step(end, 1);
        if (!free(one)) break;
        let take = [];
        if (far(one) >= need) take = [{ poly: one }];
        else {
          // One divider hidden: take both only if the one after is clear paint.
          const two = step(end, 2);
          if (free(two) && far(two) >= Math.max(need, ref * 0.6)) take = [{ poly: one, inferred: true }, { poly: two, inferred: true }];
        }
        if (!take.length) break;
        for (const t of take) {
          all.push(t.poly);
          const idx = nextIndex++;
          added.push({ id: `${row}${idx}-x${Math.random().toString(36).slice(2, 7)}`, label: `${row}${idx}`, row, index: idx, poly: t.poly.map(pc), auto: true, ...(t.inferred ? { inferred: true } : {}) });
        }
        end = take[take.length - 1].poly;
      }
    }
  }
  return added;
}
