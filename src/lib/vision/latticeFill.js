// Fill a whole lot from one space that is right.
//
// A lot repeats one space: the same width along every row, the same depth,
// the same angle. Painted lines in an aerial picture can be too faint to
// find row by row, but once one space is known, every other row is a band
// of the same depth, parallel to it, with dividers exactly one space width
// apart. Each candidate band is scored by how strongly the paint falls on
// such a comb, summed along whole divider lines (much stronger evidence
// than a small patch), and spaces are placed where the dividers are seen.
//
//   1. paint: each pixel minus its neighbourhood (thin bright marks);
//   2. the picture resampled on the template's grid: s along the row (front
//      edge), d along the dividers; a band = d0 .. d0 + depth;
//   3. per band and stretch of the row, the comb strength (best phase);
//      rows = bands at least 40% as strong as the template's own band;
//   4. spaces between neighbouring dividers that are both seen (one may be
//      hidden, by a car, if the next one along is seen).
// Everything in pixels inside; polygons come back in picture percent, front
// edge first (FL, FR, BR, BL), like the other finders.

function paintOf({ data, width: w, height: h }, radius) {
  const g = new Float32Array(w * h);
  for (let i = 0; i < w * h; i += 1) g[i] = 0.299 * data[i * 4] + 0.587 * data[i * 4 + 1] + 0.114 * data[i * 4 + 2];
  // Box mean via an integral image.
  const I = new Float64Array((w + 1) * (h + 1));
  for (let y = 0; y < h; y += 1) {
    let row = 0;
    for (let x = 0; x < w; x += 1) { row += g[y * w + x]; I[(y + 1) * (w + 1) + x + 1] = I[y * (w + 1) + x + 1] + row; }
  }
  const out = new Float32Array(w * h);
  for (let y = 0; y < h; y += 1) for (let x = 0; x < w; x += 1) {
    const x0 = Math.max(0, x - radius), x1 = Math.min(w, x + radius + 1), y0 = Math.max(0, y - radius), y1 = Math.min(h, y + radius + 1);
    const s = I[y1 * (w + 1) + x1] - I[y0 * (w + 1) + x1] - I[y1 * (w + 1) + x0] + I[y0 * (w + 1) + x0];
    out[y * w + x] = Math.max(0, g[y * w + x] - s / ((x1 - x0) * (y1 - y0)));
  }
  return out;
}

function bilinear(r, w, h, x, y) {
  if (x < 0 || y < 0 || x > w - 1 || y > h - 1) return NaN;
  const x0 = Math.floor(x), y0 = Math.floor(y), x1 = Math.min(w - 1, x0 + 1), y1 = Math.min(h - 1, y0 + 1);
  const fx = x - x0, fy = y - y0;
  return (r[y0 * w + x0] * (1 - fx) + r[y0 * w + x1] * fx) * (1 - fy) + (r[y1 * w + x0] * (1 - fx) + r[y1 * w + x1] * fx) * fy;
}

const insidePoly = (p, poly) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
};

/**
 * pixels: { data (RGBA), width, height }.
 * template: a space that is right, { poly: [FL, FR, BR, BL] } in picture %.
 * opts.mask: the lot's outline in picture % (only spaces inside are placed).
 * opts.stalls: spaces already mapped (picture %): new spaces do not overlap them.
 * opts.vehicles: parked cars, boxes in picture % ({ x, y, w, h }): a car can hide a divider.
 * Returns { stalls: [{ poly, row, index }] (new ones only), rows }.
 */
export function fillLotFrom(pixels, template, opts = {}) {
  const { width: W, height: H } = pixels;
  const { mask = null, stalls: existing = [], vehicles = [], minStrength = 0.3 } = opts;
  const px = (p) => ({ x: (p.x / 100) * W, y: (p.y / 100) * H });
  const pct = (p) => ({ x: Math.round((p.x / W) * 10000) / 100, y: Math.round((p.y / H) * 10000) / 100 });
  const [FL, FR, , BL] = template.poly.map(px);
  const P = Math.hypot(FR.x - FL.x, FR.y - FL.y), D = Math.hypot(BL.x - FL.x, BL.y - FL.y);
  if (P < 4 || D < 4) return { stalls: [], rows: 0 };
  const u = { x: (FR.x - FL.x) / P, y: (FR.y - FL.y) / P }, v = { x: (BL.x - FL.x) / D, y: (BL.y - FL.y) / D };
  const det = u.x * v.y - u.y * v.x;
  if (Math.abs(det) < 0.3) return { stalls: [], rows: 0 }; // a degenerate (flat) template
  const at = (s, d) => ({ x: FL.x + s * u.x + d * v.x, y: FL.y + s * u.y + d * v.y });
  const toSD = (p) => { const dx = p.x - FL.x, dy = p.y - FL.y; return { s: (dx * v.y - dy * v.x) / det, d: (u.x * dy - u.y * dx) / det }; };
  const outline = mask?.length >= 3 ? mask.map(px) : [{ x: 0, y: 0 }, { x: W, y: 0 }, { x: W, y: H }, { x: 0, y: H }];
  const inMask = (p) => insidePoly(p, outline);
  // 2. The grid: the range of s and d over the outline.
  const sd = outline.map(toSD);
  const s0 = Math.floor(Math.min(...sd.map((q) => q.s))) - 1, s1 = Math.ceil(Math.max(...sd.map((q) => q.s))) + 1;
  const d0 = Math.floor(Math.min(...sd.map((q) => q.d))) - 1, d1 = Math.ceil(Math.max(...sd.map((q) => q.d))) + 1;
  const NS = s1 - s0 + 1, ND = d1 - d0 + 1;
  if (NS * ND > 6e6) return { stalls: [], rows: 0 };
  const paint = paintOf(pixels, Math.max(2, Math.round(P / 3)));
  // Q[d][s]: paint on the grid; NaN outside the outline.
  const Q = new Float32Array(NS * ND);
  for (let j = 0; j < ND; j += 1) for (let i = 0; i < NS; i += 1) {
    const p = at(s0 + i, d0 + j);
    Q[j * NS + i] = inMask(p) ? bilinear(paint, W, H, p.x, p.y) : NaN;
  }
  // 3. Where dividers are, line by line along the divider direction. In
  // each stretch (8 spaces long, half overlapping) and at each d, the comb
  // strength: paint on the dividers (best phase) minus the stretch's mean,
  // smoothed a few pixels along d (dividers are long, noise is not). Rows
  // are where it is strong: from aisle to aisle, a run one depth long is
  // one row, two depths long is a back-to-back pair split in the middle.
  const L = Math.max(4 * P, Math.round(8 * P)), stepS = Math.max(2, Math.round(L / 2));
  const wins = [];
  for (let i = 0; i + L <= NS; i += stepS) wins.push(i);
  if (!wins.length) wins.push(0);
  const sm = Math.max(1, Math.round(D * 0.12));
  const lineMean = (j, i) => { // Q at (d index j, s index i), averaged +-sm along d
    let t = 0, n = 0;
    for (let k = Math.max(0, j - sm); k <= Math.min(ND - 1, j + sm); k += 1) { const q = Q[k * NS + i]; if (!Number.isNaN(q)) { t += q; n += 1; } }
    return n ? t / n : NaN;
  };
  const combLine = (j, i0) => {
    const prof = new Float32Array(L);
    let tot = 0, cnt = 0;
    for (let k = 0; k < L; k += 1) { const e = lineMean(j, i0 + k); prof[k] = e; if (!Number.isNaN(e)) { tot += e; cnt += 1; } }
    if (cnt < L * 0.6) return null;
    const mean = tot / cnt;
    let best = -Infinity, phase = 0;
    for (let ph = 0; ph < P; ph += 0.5) {
      let c = 0, n = 0;
      for (let x = ph; x < L; x += P) {
        const k = Math.round(x);
        let m = -Infinity;
        for (const kk of [k - 1, k, k + 1]) if (kk >= 0 && kk < L && !Number.isNaN(prof[kk]) && prof[kk] > m) m = prof[kk];
        if (m > -Infinity) { c += m; n += 1; }
      }
      if (n >= 3 && c / n > best) { best = c / n; phase = ph; }
    }
    return best > -Infinity ? { strength: best - mean, phase, mean } : null;
  };
  const M = wins.map((i0) => { const a = []; for (let j = 0; j < ND; j += 1) a.push(combLine(j, i0)); return a; });
  // The template's own rows set the bar (its spaces are known to be real).
  const tc = toSD(px(template.poly.reduce((a, q) => ({ x: a.x + q.x / 4, y: a.y + q.y / 4 }), { x: 0, y: 0 })));
  const twi = wins.reduce((bi, i0, k) => (Math.abs(i0 + L / 2 - (tc.s - s0)) < Math.abs(wins[bi] + L / 2 - (tc.s - s0)) ? k : bi), 0);
  let ref = 0, refN = 0;
  for (let j = Math.round(-d0 + D * 0.2); j <= Math.round(-d0 + D * 0.8); j += 1) { const c = M[twi][j]; if (c) { ref += c.strength; refN += 1; } }
  ref = refN ? ref / refN : 0;
  if (ref <= 0) return { stalls: [], rows: 0 };
  const bar = ref * minStrength;
  const picks = [];
  wins.forEach((i0, wi) => {
    const m = M[wi];
    for (let j = 0; j < ND;) {
      if (!m[j] || m[j].strength < bar) { j += 1; continue; }
      let j1 = j;
      while (j1 + 1 < ND && m[j1 + 1] && m[j1 + 1].strength >= bar) j1 += 1;
      const len = j1 - j + 1;
      const n = Math.round(len / D);
      if (n >= 1 && len >= D * 0.7 && len <= n * D * 1.35 + 2) {
        // n rows over the run; the phase and strength of each from its middle.
        for (let r = 0; r < n; r += 1) {
          const b = Math.round(j + (len - n * D) / 2 + r * D);
          const mid = m[Math.min(ND - 1, Math.round(b + D / 2))] || m[j];
          let st = 0, cn = 0;
          for (let k = b; k < b + D && k < ND; k += 1) if (m[k]) { st += m[k].strength; cn += 1; }
          // Front: the aisle side. Alone: the side nearer the run's ends does not
          // tell; a pair faces away from each other.
          const front = n === 1 ? "top" : r % 2 === 0 ? "top" : "bottom";
          picks.push({ wi, b, strength: cn ? st / cn : 0, phase: mid.phase, mean: mid.mean, front });
        }
      }
      j = j1 + 1;
    }
  });
  // A row runs on through neighbouring stretches: picks of the same row are
  // grouped, and the row's position is fitted as a straight line along it
  // (robust: the median of pairwise slopes). One stretch that judged the
  // row's ends a little off does not shift its spaces, and a template turned
  // a degree or two (its dividers fit, its row direction drifts) is put
  // right by the row itself.
  {
    const groups = [];
    for (const pk of [...picks].sort((p1, p2) => p1.wi - p2.wi || p1.b - p2.b)) {
      const g = groups.find((gr) => pk.wi - gr.lastWi <= 2 && pk.wi !== gr.lastWi && Math.abs(pk.b - gr.lastB) < D * 0.4);
      if (g) { g.items.push(pk); g.lastWi = pk.wi; g.lastB = pk.b; }
      else groups.push({ items: [pk], lastWi: pk.wi, lastB: pk.b });
    }
    const med = (a) => { const c = [...a].sort((x, y) => x - y); return c[Math.floor(c.length / 2)]; };
    for (const g of groups) {
      const pts = g.items.map((q) => ({ s: wins[q.wi] + L / 2, b: q.b }));
      let k = 0;
      if (pts.length >= 3) {
        const sl = [];
        for (let i = 0; i < pts.length; i += 1) for (let j = i + 1; j < pts.length; j += 1) if (pts[j].s !== pts[i].s) sl.push((pts[j].b - pts[i].b) / (pts[j].s - pts[i].s));
        k = sl.length ? med(sl) : 0;
        if (Math.abs(k) > 0.1) k = 0; // more than ~6 degrees: not a drift, leave it
      }
      const b0 = med(pts.map((q) => q.b - k * q.s));
      const fronts = g.items.filter((q) => q.front === "top").length;
      for (const q of g.items) { q.b = Math.round(b0 + k * (wins[q.wi] + L / 2)); q.slope = k; q.front = fronts * 2 >= g.items.length ? "top" : "bottom"; }
    }
  }
  // Evidence for one divider at (band b, grid column i): mean paint along its middle.
  const a0 = Math.round(D * 0.15), a1 = Math.max(a0 + 2, Math.round(D * 0.85));
  const E = (b, i) => {
    let t = 0, n = 0;
    for (let j = b + a0; j < b + a1; j += 1) { if (j < 0 || j >= ND || i < 0 || i >= NS) continue; const q = Q[j * NS + i]; if (!Number.isNaN(q)) { t += q; n += 1; } }
    return n >= (a1 - a0) * 0.8 ? t / n : NaN;
  };
  // 4. Spaces: dividers at i0 + phase + kP; one between two seen dividers.
  const carIn = (poly) => vehicles.some((c) => { const cx = ((c.x + c.w / 2) / 100) * W, cy = ((c.y + c.h / 2) / 100) * H; return insidePoly({ x: cx, y: cy }, poly); });
  const placed = new Map(); // key band|divider index -> stall
  const existingPx = existing.map((st) => st.poly.map(px));
  const centreOf = (poly) => ({ x: poly.reduce((a, q) => a + q.x, 0) / poly.length, y: poly.reduce((a, q) => a + q.y, 0) / poly.length });
  for (const pk of picks) {
    const i0 = wins[pk.wi];
    // The dividers along this stretch, by absolute grid index (s0 + i0 + phase + kP).
    const first = i0 + pk.phase;
    const seen = [];
    for (let x = first; x < i0 + L; x += P) {
      const k = Math.round(x);
      let m = -Infinity;
      for (const kk of [k - 1, k, k + 1]) { const e = E(pk.b, kk); if (!Number.isNaN(e) && e > m) m = e; }
      seen.push({ x, on: m > -Infinity && m - pk.mean >= pk.strength * (opts.seen ?? 0.5) });
    }
    const frontTop = pk.front === "top";
    for (let k = 0; k + 1 < seen.length; k += 1) {
      const a = seen[k], b = seen[k + 1];
      const bothSeen = a.on && b.on;
      // The row's fitted line: its depth position moves with the slope along it.
      const mid = i0 + L / 2, slope = pk.slope || 0;
      const sA = s0 + a.x, sB = s0 + b.x, dA = d0 + pk.b + slope * (a.x - mid), dB = d0 + pk.b + slope * (b.x - mid);
      const quad = [at(sA, dA), at(sB, dB), at(sB, dB + D), at(sA, dA + D)];
      const hidden = !bothSeen && (a.on || b.on) && carIn(quad);
      if (!bothSeen && !hidden) continue;
      if (!quad.every(inMask)) continue;
      // The same space from an overlapping stretch: keyed by band and divider position.
      const key = `${pk.b}|${Math.round(sA / P)}`;
      if (placed.has(key)) continue;
      const c = centreOf(quad);
      if (existingPx.some((e) => insidePoly(c, e) || insidePoly(centreOf(e), quad))) continue;
      const poly = frontTop ? quad : [quad[2], quad[3], quad[0], quad[1]];
      placed.set(key, { poly, band: (dA + dB) / 2, s: sA, strength: pk.strength });
    }
  }
  // Two candidates over the same ground (from neighbouring stretches, or
  // bands part of a depth apart): the stronger stays.
  const list = [...placed.values()].sort((p1, p2) => p2.strength - p1.strength);
  const kept = [];
  for (const st of list) {
    if (kept.some((k) => Math.abs(k.s - st.s) < P * 0.6 && Math.abs(k.band - st.band) < D * 0.6)) continue;
    kept.push(st);
  }
  kept.sort((p1, p2) => p1.band - p2.band || p1.s - p2.s);
  // Rows (labels): by band.
  const rows = new Map();
  const letter = (i) => (i < 26 ? String.fromCharCode(65 + i) : `${String.fromCharCode(65 + Math.floor(i / 26) - 1)}${String.fromCharCode(65 + (i % 26))}`);
  const out = [];
  for (const st of kept) {
    const rk = Math.round(st.band / Math.max(1, D * 0.5));
    if (!rows.has(rk)) rows.set(rk, { letter: letter(rows.size), n: 0 });
    const r = rows.get(rk);
    r.n += 1;
    out.push({ poly: st.poly.map(pct), row: r.letter, index: r.n });
  }
  return { stalls: out, rows: rows.size };
}

// New spaces get row letters not used yet, labels and ids like the other finders.
export function labelNew(newStalls, existing = []) {
  const used = new Set(existing.map((s) => s.row));
  const letter = (i) => (i < 26 ? String.fromCharCode(65 + i) : `${String.fromCharCode(65 + Math.floor(i / 26) - 1)}${String.fromCharCode(65 + (i % 26))}`);
  const map = new Map();
  let next = 0;
  return newStalls.map((s) => {
    if (!map.has(s.row)) { while (used.has(letter(next))) next += 1; map.set(s.row, letter(next)); used.add(letter(next)); }
    const row = map.get(s.row);
    return { poly: s.poly, row, index: s.index, label: `${row}${s.index}`, id: `${row}${s.index}-l${Math.random().toString(36).slice(2, 7)}`, auto: true };
  });
}

// Spaces a lot of this size could hold (the outline's area over one space's
// area, times the share of a typical lot that is spaces, not aisles).
export function roughCapacity(template, mask, width, height) {
  const px = (p) => ({ x: (p.x / 100) * width, y: (p.y / 100) * height });
  const area = (poly) => Math.abs(poly.reduce((a, p, i) => { const q = poly[(i + 1) % poly.length]; return a + p.x * q.y - q.x * p.y; }, 0)) / 2;
  const one = area(template.poly.map(px));
  const lot = mask?.length >= 3 ? area(mask.map(px)) : width * height;
  return one > 0 ? (lot / one) * 0.55 : 0;
}

// A template a little off (a found space slightly too narrow, turned, or
// half a row out) would make the whole fill wrong. It is corrected first:
// the row angle, the divider angle, the width and the band's position are
// varied, and the version on which the paint falls most strongly as a comb
// along 12 spaces of row wins. Returns { template, strength } (strength in
// paint levels, comparable between templates in the same picture).
export function refineTemplate(pixels, template, { paint = null } = {}) {
  const { width: W, height: H } = pixels;
  const px = (p) => ({ x: (p.x / 100) * W, y: (p.y / 100) * H });
  const pct = (p) => ({ x: Math.round((p.x / W) * 10000) / 100, y: Math.round((p.y / H) * 10000) / 100 });
  const [FL, FR, , BL] = template.poly.map(px);
  const P0 = Math.hypot(FR.x - FL.x, FR.y - FL.y), D = Math.hypot(BL.x - FL.x, BL.y - FL.y);
  if (P0 < 4 || D < 4) return { template, strength: 0 };
  const pm = paint || paintOf(pixels, Math.max(2, Math.round(P0 / 3)));
  const au0 = Math.atan2(FR.y - FL.y, FR.x - FL.x), av0 = Math.atan2(BL.y - FL.y, BL.x - FL.x);
  const C = { x: (FR.x + BL.x) / 2, y: (FR.y + BL.y) / 2 }; // the space's centre
  const span = Math.round(6 * P0);
  const score = (au, av, P, off) => {
    const u = { x: Math.cos(au), y: Math.sin(au) }, v = { x: Math.cos(av), y: Math.sin(av) };
    // Band from the centre: d in [-D/2, D/2] shifted by off; middle 70%.
    const prof = new Float32Array(2 * span + 1);
    let tot = 0, cnt = 0;
    for (let k = -span; k <= span; k += 1) {
      let t = 0, n = 0;
      for (let d = -D * 0.35; d <= D * 0.35; d += 1) {
        const x = C.x + k * u.x + (d + off) * v.x, y = C.y + k * u.y + (d + off) * v.y;
        const q = bilinear(pm, W, H, x, y);
        if (!Number.isNaN(q)) { t += q; n += 1; }
      }
      const e = n ? t / n : NaN;
      prof[k + span] = e;
      if (!Number.isNaN(e)) { tot += e; cnt += 1; }
    }
    if (cnt < prof.length * 0.6) return { s: -Infinity };
    const mean = tot / cnt;
    let best = -Infinity, phase = 0;
    for (let ph = 0; ph < P; ph += 0.5) {
      let c = 0, n = 0;
      for (let x = ph; x < prof.length; x += P) {
        const k = Math.round(x);
        let m = -Infinity;
        for (const kk of [k - 1, k, k + 1]) if (kk >= 0 && kk < prof.length && !Number.isNaN(prof[kk]) && prof[kk] > m) m = prof[kk];
        if (m > -Infinity) { c += m; n += 1; }
      }
      if (n >= 5 && c / n > best) { best = c / n; phase = ph; }
    }
    return { s: best - mean, phase };
  };
  const deg = Math.PI / 180;
  let cur = { au: au0, av: av0, P: P0, off: 0 };
  let curS = score(cur.au, cur.av, cur.P, cur.off);
  // Coarse to fine: each parameter in turn, a few rounds.
  for (const [dA, dP, dO] of [[3, 0.06, D * 0.25], [1, 0.02, D * 0.1], [0.5, 0.01, 1]]) {
    for (let round = 0; round < 3; round += 1) {
      let moved = false;
      const tryIt = (cand) => { const sc = score(cand.au, cand.av, cand.P, cand.off); if (sc.s > curS.s) { cur = cand; curS = sc; moved = true; } };
      for (const k of [-3, -2, -1, 1, 2, 3]) tryIt({ ...cur, au: cur.au + k * dA * deg });
      for (const k of [-3, -2, -1, 1, 2, 3]) tryIt({ ...cur, av: cur.av + k * dA * deg });
      for (const k of [-3, -2, -1, 1, 2, 3]) { const P = cur.P * (1 + k * dP); if (P > 3) tryIt({ ...cur, P }); }
      for (const k of [-2, -1, 1, 2]) tryIt({ ...cur, off: cur.off + k * dO });
      if (!moved) break;
    }
  }
  // Keep within sane limits of the original (a template is a hint, not noise).
  if (Math.abs(cur.P / P0 - 1) > 0.35 || Math.abs(cur.off) > D * 0.6) return { template, strength: curS.s > 0 ? curS.s : 0 };
  const u = { x: Math.cos(cur.au), y: Math.sin(cur.au) }, v = { x: Math.cos(cur.av), y: Math.sin(cur.av) };
  // The depth: how far the dividers run along their own direction here.
  // A run is one row, or two back to back; a real space is about 1.3 to 3.3
  // times as deep as it is wide, which tells which.
  const combAtD = (dd) => {
    let t = 0, n = 0, tot = 0, cnt = 0;
    for (let k = -span; k <= span; k += 1) {
      let e = 0, m = 0;
      for (let d = dd - 2; d <= dd + 2; d += 1) { const q = bilinear(pm, W, H, C.x + k * u.x + d * v.x, C.y + k * u.y + d * v.y); if (!Number.isNaN(q)) { e += q; m += 1; } }
      if (!m) continue;
      e /= m; tot += e; cnt += 1;
      const x = k + span - curS.phase, r = ((x % cur.P) + cur.P) % cur.P;
      if (r < 1.2 || r > cur.P - 1.2) { t += e; n += 1; }
    }
    return n && cnt ? t / n - tot / cnt : 0;
  };
  let Dn = D, off = cur.off;
  {
    const lim = Math.round(D * 3.5), prof = [];
    for (let dd = -lim; dd <= lim; dd += 1) prof.push(combAtD(dd));
    const sm = prof.map((_, i) => (prof[Math.max(0, i - 2)] + prof[Math.max(0, i - 1)] + prof[i] + prof[Math.min(prof.length - 1, i + 1)] + prof[Math.min(prof.length - 1, i + 2)]) / 5);
    const c = lim + Math.round(cur.off);
    const peak = Math.max(...sm.slice(Math.max(0, c - Math.round(D / 2)), c + Math.round(D / 2) + 1));
    if (peak > 0) {
      let a = c, b = c;
      while (a > 0 && sm[a - 1] >= peak * 0.35) a -= 1;
      while (b < sm.length - 1 && sm[b + 1] >= peak * 0.35) b += 1;
      const run = b - a + 1;
      let bestN = 0, bestErr = Infinity;
      for (const n of [1, 2]) { const ratio = run / n / cur.P; if (ratio >= 1.3 && ratio <= 3.3 && Math.abs(ratio - 2.2) < bestErr) { bestErr = Math.abs(ratio - 2.2); bestN = n; } }
      if (bestN) {
        Dn = run / bestN;
        // The row of the run that holds the template's centre.
        const startD = a - lim, idx = Math.max(0, Math.min(bestN - 1, Math.floor((cur.off - startD) / Dn)));
        off = startD + idx * Dn + Dn / 2;
      }
    }
  }
  // The space: its left divider on the comb nearest the old centre.
  const lead = -span + curS.phase; // s of a divider relative to C
  const k0 = Math.round((0 - lead) / cur.P - 0.5);
  const sL = lead + k0 * cur.P;
  const c0 = { x: C.x + off * v.x - (Dn / 2) * v.x, y: C.y + off * v.y - (Dn / 2) * v.y };
  const fl = { x: c0.x + sL * u.x, y: c0.y + sL * u.y };
  const poly = [fl, { x: fl.x + cur.P * u.x, y: fl.y + cur.P * u.y }, { x: fl.x + cur.P * u.x + Dn * v.x, y: fl.y + cur.P * u.y + Dn * v.y }, { x: fl.x + Dn * v.x, y: fl.y + Dn * v.y }];
  return { template: { ...template, poly: poly.map(pct) }, strength: curS.s };
}

// Fill from the best of several possible templates (each corrected first).
export function fillLotAuto(pixels, candidates, opts = {}) {
  let best = null;
  for (const t of candidates.filter(Boolean)) {
    const r = refineTemplate(pixels, t);
    if (r.strength > 0 && (!best || r.strength > best.strength)) best = r;
  }
  if (!best) return { stalls: [], rows: 0, template: null, dropped: [] };
  // Spaces found before that disagree with the lot's pattern (turned more
  // than 12 degrees, or a third wider or narrower) were guesses: dropped, so
  // the fill can put the right ones there. Spaces added by hand stay.
  let dropped = [];
  let others = opts.stalls || [];
  if (opts.dropMismatched) {
    const geo = (poly) => {
      const [a, b] = poly.map((p) => ({ x: (p.x / 100) * pixels.width, y: (p.y / 100) * pixels.height }));
      return { ang: Math.atan2(b.y - a.y, b.x - a.x), w: Math.hypot(b.x - a.x, b.y - a.y) };
    };
    const t = geo(best.template.poly);
    const off = (s) => {
      if (s.auto === false || s.poly?.length !== 4) return false;
      const g = geo(s.poly);
      let da = Math.abs(g.ang - t.ang) % Math.PI;
      da = Math.min(da, Math.PI - da);
      return da > (12 * Math.PI) / 180 || Math.abs(g.w / t.w - 1) > 0.33;
    };
    dropped = others.filter(off);
    others = others.filter((s) => !off(s));
  }
  return { ...fillLotFrom(pixels, best.template, { ...opts, stalls: others }), template: best.template, strength: best.strength, dropped, kept: others };
}

// Middle spaces of the `n` longest rows (at least `min` spaces each).
export function templatesFrom(stalls, n = 3, min = 5) {
  const rows = new Map();
  for (const s of stalls) { if (!s.row || s.poly?.length !== 4) continue; if (!rows.has(s.row)) rows.set(s.row, []); rows.get(s.row).push(s); }
  const cx = (s) => s.poly.reduce((a, q) => a + q.x, 0) / 4;
  return [...rows.values()].filter((r) => r.length >= min).sort((a, b) => b.length - a.length).slice(0, n)
    .map((r) => r.sort((a, b) => cx(a) - cx(b))[Math.floor(r.length / 2)]);
}
