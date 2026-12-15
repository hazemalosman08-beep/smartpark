// A camera's mapped lot (its top-down plan, in plan units) placed inside the
// lot's outline on the campus map (local metres, x east, y south; the plan
// is y-down too, so no mirror is needed by default).
//
// Automatic: the plan's long side along the outline's long side, spaces at
// their real size (a painted space is ~2.5 m wide) unless that does not fit,
// centred in the lot. Staff can turn it (90°), flip it, move and resize it:
// a camera's picture can face any way.

const SPACE_WIDTH_M = 2.5;
// Staff fine turn (degrees, on top of the quarter turns), for lining a photo up.
const tiltOf = (adjust) => ((adjust?.tilt || 0) * Math.PI) / 180;

function hull(pts) {
  const p = [...pts].sort((a, b) => a.x - b.x || a.y - b.y);
  if (p.length < 3) return p;
  const cross = (o, a, b) => (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  const lower = [], upper = [];
  for (const q of p) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop(); lower.push(q); }
  for (let i = p.length - 1; i >= 0; i -= 1) { const q = p[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop(); upper.push(q); }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

/** Smallest rectangle around points: centre, angle of its long side, long and short size. */
export function orientedRect(pts) {
  const h = hull(pts);
  let best = null;
  for (let i = 0; i < h.length; i += 1) {
    const a = h[i], b = h[(i + 1) % h.length];
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    const c = Math.cos(ang), s = Math.sin(ang);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const p of h) { const u = p.x * c + p.y * s, v = -p.x * s + p.y * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const area = (u1 - u0) * (v1 - v0);
    if (!best || area < best.area) {
      const uc = (u0 + u1) / 2, vc = (v0 + v1) / 2;
      const w = u1 - u0, hh = v1 - v0;
      best = { area, cx: uc * c - vc * s, cy: uc * s + vc * c, angle: w >= hh ? ang : ang + Math.PI / 2, long: Math.max(w, hh), short: Math.min(w, hh) };
    }
  }
  return best || { cx: 0, cy: 0, angle: 0, long: 1, short: 1, area: 1 };
}

/**
 * Placement of a plan's stalls (each with poly) in a lot outline (metres),
 * with staff adjustments { rot (quarter turns), flip, size (x), dx, dy (m) }.
 */
export function placementFor(stalls, lotOuter, adjust = {}, { fill = null } = {}) {
  // A satellite picture of the lot: its extent (the picture, or the lot
  // corners marked on it) is stretched to fill the lot's outline exactly.
  if (fill) return fillPlacement(fill, lotOuter, adjust);
  const pp = stalls.flatMap((s) => s.poly);
  const a = orientedRect(pp), b = orientedRect(lotOuter);
  // Real size from the spaces' widths (their short sides), capped to fit.
  const widths = stalls.map((s) => {
    const q = s.poly;
    const e1 = Math.hypot(q[1].x - q[0].x, q[1].y - q[0].y), e2 = Math.hypot(q[2].x - q[1].x, q[2].y - q[1].y);
    return Math.min(e1, e2);
  }).filter((w) => w > 0).sort((x, y) => x - y);
  const real = widths.length ? SPACE_WIDTH_M / widths[Math.floor(widths.length / 2)] : 1;
  const fit = Math.min(b.long / a.long, b.short / a.short);
  const scale = Math.min(real, fit) * (adjust.size || 1);
  return {
    pcx: a.cx, pcy: a.cy, cx: b.cx + (adjust.dx || 0), cy: b.cy + (adjust.dy || 0),
    angle: b.angle - a.angle + ((adjust.rot || 0) * Math.PI) / 2 + tiltOf(adjust), scale, sx: scale, sy: scale, flip: Boolean(adjust.flip),
  };
}

/** fill: the plan box { w, h } (plan units, from 0,0) -> fills the lot's oriented rectangle. */
function fillPlacement(fill, lotOuter, adjust) {
  const b = orientedRect(lotOuter);
  // Quarter turns from "plan x along the lot's long side".
  const q = (((fill.w >= fill.h ? 0 : 1) + (adjust.rot || 0)) % 4 + 4) % 4;
  const along = q % 2 === 0;
  const k = adjust.size || 1;
  const sx = ((along ? b.long : b.short) / fill.w) * k, sy = ((along ? b.short : b.long) / fill.h) * k;
  return {
    pcx: fill.w / 2, pcy: fill.h / 2, cx: b.cx + (adjust.dx || 0), cy: b.cy + (adjust.dy || 0),
    angle: b.angle + (q * Math.PI) / 2 + tiltOf(adjust), scale: Math.sqrt(sx * sy), sx, sy, flip: Boolean(adjust.flip),
  };
}

/**
 * A lot's own outline in its plan (the crop drawn round the lot in the photo,
 * or the hull of its spaces) fitted INSIDE the map lot's outline: turned to
 * the lot (of the four quarter turns, the one that covers the lot best) and
 * scaled as big as fits. Staff adjustments go on top.
 */
export function fitInsidePlacement(outline, lotOuter, adjust = {}) {
  const a = orientedRect(outline), b = orientedRect(lotOuter);
  const xs = lotOuter.map((p) => p.x), ys = lotOuter.map((p) => p.y);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const N = 40, cells = [];
  for (let i = 0; i < N; i += 1) for (let j = 0; j < N; j += 1) cells.push({ x: x0 + ((i + 0.5) / N) * (x1 - x0), y: y0 + ((j + 0.5) / N) * (y1 - y0) });
  const inLot = cells.map((q) => insidePoly(q, lotOuter));
  const tried = [];
  for (let k = 0; k < 4; k += 1) {
    const along = k % 2 === 0;
    const scale = along ? Math.min(b.long / a.long, b.short / a.short) : Math.min(b.short / a.long, b.long / a.short);
    const pl = { pcx: a.cx, pcy: a.cy, cx: b.cx, cy: b.cy, angle: b.angle - a.angle + (k * Math.PI) / 2, scale, sx: scale, sy: scale, flip: false };
    const shape = outline.map((q) => toCampus(q, pl));
    let both = 0, either = 0;
    cells.forEach((q, i) => { const o = insidePoly(q, shape); if (o && inLot[i]) both += 1; if (o || inLot[i]) either += 1; });
    const score = either ? both / either : 0;
    tried.push({ score, pl });
  }
  // A lot's rows look alike either way round: of the turns that fit about as
  // well, the least turned (a satellite picture is north-up, like the map).
  const top = Math.max(...tried.map((t) => t.score));
  const turn = (t) => Math.abs(Math.atan2(Math.sin(t.pl.angle), Math.cos(t.pl.angle)));
  const best = tried.filter((t) => t.score >= top - 0.05).sort((x, y) => turn(x) - turn(y))[0];
  const pl = best.pl, k = adjust.size || 1;
  return { ...pl, cx: pl.cx + (adjust.dx || 0), cy: pl.cy + (adjust.dy || 0), angle: pl.angle + ((adjust.rot || 0) * Math.PI) / 2 + tiltOf(adjust),
    scale: pl.scale * k, sx: pl.scale * k, sy: pl.scale * k, flip: Boolean(adjust.flip), fit: best.score };
}
/** A plan point -> campus metres. */
export function toCampus(p, pl) {
  let x = (p.x - pl.pcx) * (pl.sx ?? pl.scale);
  const y = (p.y - pl.pcy) * (pl.sy ?? pl.scale);
  if (pl.flip) x = -x;
  const c = Math.cos(pl.angle), s = Math.sin(pl.angle);
  return { x: pl.cx + (x * c - y * s), y: pl.cy + (x * s + y * c) };
}

/** The inverse of toCampus: a campus point (metres) in the plan's units. */
export function fromCampus(p, pl) {
  const dx = p.x - pl.cx, dy = p.y - pl.cy;
  const c = Math.cos(pl.angle), s = Math.sin(pl.angle);
  let x = dx * c + dy * s;
  const y = -dx * s + dy * c;
  if (pl.flip) x = -x;
  return { x: x / (pl.sx ?? pl.scale) + pl.pcx, y: y / (pl.sy ?? pl.scale) + pl.pcy };
}

/**
 * The campus buildings around a placed lot, in the lot plan's units, for the
 * lot's own guide: [{ id, name, points }]. Buildings within `reach` metres of
 * the lot's spaces.
 */
export function buildingsAround(buildings, spacesOnCampus, pl, reach = 60) {
  const pts = spacesOnCampus.flatMap((s) => s.poly);
  if (!pts.length) return [];
  const xs = pts.map((p) => p.x), ys = pts.map((p) => p.y);
  const box = { x0: Math.min(...xs) - reach, x1: Math.max(...xs) + reach, y0: Math.min(...ys) - reach, y1: Math.max(...ys) + reach };
  return (buildings || [])
    .filter((b) => !b.part && b.outer?.length >= 3 && b.outer.some((p) => p.x >= box.x0 && p.x <= box.x1 && p.y >= box.y0 && p.y <= box.y1))
    .map((b) => ({ id: `osm-${b.id}`, name: b.name || "", points: b.outer.map((p) => fromCampus(p, pl)) }));
}

/** Distance from a point to a polygon (0 inside), and the closest point on it. */
export function pointToPolygon(p, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  let best = { d: Infinity, at: p };
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L));
    const q = { x: a.x + t * dx, y: a.y + t * dy };
    const d = Math.hypot(p.x - q.x, p.y - q.y);
    if (d < best.d) best = { d, at: q };
  }
  return inside ? { d: 0, at: best.at } : best;
}

const centreOfPts = (pts) => ({ x: pts.reduce((t, p) => t + p.x, 0) / pts.length, y: pts.reduce((t, p) => t + p.y, 0) / pts.length });
function insidePoly(p, poly) {
  let r = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) r = !r;
  }
  return r;
}
const nearPoly = (p, poly, d) => insidePoly(p, poly) || poly.some((q) => Math.hypot(q.x - p.x, q.y - p.y) < d);

/**
 * A lot plan with the real buildings around it ([{ id, name, points }] in
 * plan units): their outlines replace hand-drawn ones in the same place, and
 * named ones become places to walk to (unless a door of that name is there).
 */
export function withSurroundings(lot, surroundings) {
  if (!surroundings?.length) return lot;
  const real = surroundings.filter((b) => b.points.length >= 3);
  const own = lot.footprints.filter((f) => !real.some((b) => insidePoly(centreOfPts(f.points), b.points) || insidePoly(centreOfPts(b.points), f.points)));
  const unit = 1 / (lot.metersPerUnit || 1);
  // Named map buildings become places to walk to (not where a door already is).
  const named = real.filter((b) => b.name && !lot.buildings.some((d) => nearPoly(d, b.points, 8 * unit) && d.name.toLowerCase() === b.name.toLowerCase()));
  const extra = named.filter((b) => !lot.buildings.some((d) => insidePoly(d, b.points)))
    .map((b) => ({ id: b.id, name: b.name, ...centreOfPts(b.points) }));
  return { ...lot, footprints: [...own, ...real.map((b) => ({ id: b.id, points: b.points }))], buildings: [...lot.buildings, ...extra] };
}

// ---------------------------------------------------------------------------
// A lot built by hand, placed on the real map by itself: at its real size
// (the builder works in metres), turned and moved until its spaces sit on
// the map's parking areas and its buildings on the map's buildings.

const bboxOf = (poly) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of poly) { x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y); x1 = Math.max(x1, p.x); y1 = Math.max(y1, p.y); }
  return { x0, y0, x1, y1 };
};
const inBox = (p, b) => p.x >= b.x0 && p.x <= b.x1 && p.y >= b.y0 && p.y <= b.y1;

/**
 * planLot: deriveLot() of the hand-built plan; mpu: metres per plan unit;
 * parking / buildings: the map's (local metres, with outer).
 * Returns { placement (rigid, real size), lotId, lotIds, fit (share of
 * spaces on the map's parking), buildingFit (how well the drawn buildings
 * match the map's, both ways, 0..1; null when none are drawn) } or null when nothing
 * fits. A big lot elsewhere can hold any plan, so a place only counts as
 * this lot's when the buildings agree too (see fitsPlace).
 */
export function autoPlaceHand(planLot, mpu, parking, buildings = []) {
  const stalls = planLot?.stalls || [];
  if (!stalls.length || !(mpu > 0) || !parking?.length) return null;
  const pts = stalls.map((s) => centreOfPts(s.poly));
  const pc = centreOfPts(pts);
  const lots = parking.filter((p) => p.outer?.length >= 3).map((p) => ({ id: p.id, poly: p.outer, box: bboxOf(p.outer) }));
  // Points over a building (a 6 x 6 grid inside it), to see how
  // much of it lands on a real building of the map.
  const grid = (poly, n = 6) => {
    const b = bboxOf(poly), out = [];
    for (let i = 0; i < n; i += 1) for (let j = 0; j < n; j += 1) {
      const q = { x: b.x0 + ((i + 0.5) / n) * (b.x1 - b.x0), y: b.y0 + ((j + 0.5) / n) * (b.y1 - b.y0) };
      if (insidePoly(q, poly)) out.push(q);
    }
    return out.length ? out : [centreOfPts(poly)];
  };
  const blds = (buildings || []).filter((b) => !b.part && b.outer?.length >= 3).map((b) => ({ poly: b.outer, box: bboxOf(b.outer), grid: grid(b.outer) }));
  const footPolys = (planLot.footprints || []).map((f) => f.points);
  const feet = footPolys.map((f) => grid(f));
  const hit = (p, list) => list.find((l) => inBox(p, l.box) && insidePoly(p, l.poly));
  const place = (t, p) => {
    let x = (p.x - pc.x) * mpu;
    const y = (p.y - pc.y) * mpu;
    if (t.flip) x = -x;
    const c = Math.cos(t.angle), s = Math.sin(t.angle);
    return { x: t.cx + x * c - y * s, y: t.cy + x * s + y * c };
  };
  // How far inside its lot a space is (up to 8 m): among fits that are
  // equally good, the one centred in the mapped lots wins.
  const depth = (q, poly) => {
    let d = Infinity;
    for (let i = 0; i < poly.length; i += 1) {
      const a = poly[i], b = poly[(i + 1) % poly.length];
      const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy || 1;
      const u = Math.max(0, Math.min(1, ((q.x - a.x) * dx + (q.y - a.y) * dy) / L));
      d = Math.min(d, Math.hypot(q.x - a.x - u * dx, q.y - a.y - u * dy));
    }
    return Math.min(d, 8);
  };
  // Both ways: each drawn building over a real one, and that real one
  // mostly under the drawn one (same size and shape, not just any roof).
  const match = (t) => {
    if (!feet.length) return null;
    let sum = 0;
    footPolys.forEach((poly, i) => {
      const under = new Map();
      for (const p of feet[i]) { const b = hit(place(t, p), blds); if (b) under.set(b, (under.get(b) || 0) + 1); }
      const [b, n] = [...under.entries()].sort((x, y) => y[1] - x[1])[0] || [];
      if (!b) return;
      const onCampus = poly.map((p) => place(t, p));
      const back = b.grid.filter((q) => insidePoly(q, onCampus)).length / b.grid.length;
      sum += Math.min(n / feet[i].length, back);
    });
    return sum / feet.length;
  };
  // Share of the drawn buildings over the map's buildings (0..1; null when none drawn).
  const cover = (t) => (feet.length ? feet.reduce((sum, g) => sum + g.filter((p) => hit(place(t, p), blds)).length / g.length, 0) / feet.length : 0);
  const score = (t) => {
    let on = 0, bad = 0, fb = 0, deep = 0;
    for (const p of pts) {
      const q = place(t, p), l = hit(q, lots);
      if (l) { on += 1; deep += depth(q, l.poly); } else if (hit(q, blds)) bad += 1;
    }
    fb = cover(t);
    return on / pts.length - (1.5 * bad) / pts.length + 0.5 * fb + (0.05 * deep) / (8 * pts.length);
  };
  // Starts: every map lot, its sides in each of the 4 directions, mirrored
  // or not, with the plan's centre (or one of its quarters) on the lot.
  const span = Math.max(...pts.map((p) => Math.hypot(p.x - pc.x, p.y - pc.y))) * mpu;
  const quarters = [pc, ...[[1, 1], [1, -1], [-1, 1], [-1, -1]].map(([a, b]) => {
    const q = pts.filter((p) => (p.x - pc.x) * a >= 0 && (p.y - pc.y) * b >= 0);
    return q.length ? centreOfPts(q) : pc;
  })];
  const starts = [];
  for (const L of lots.slice(0, 60)) {
    const r = orientedRect(L.poly);
    for (let k = 0; k < 4; k += 1) for (const flip of [false, true]) {
      const angle = r.angle + (k * Math.PI) / 2;
      for (const a of quarters) {
        const off = place({ cx: 0, cy: 0, angle, flip }, a);
        const t = { cx: r.cx - off.x, cy: r.cy - off.y, angle, flip };
        starts.push({ t, s: score(t) });
      }
    }
  }
  starts.sort((a, b) => b.s - a.s);
  let best = null;
  for (const st of starts.slice(0, 8)) {
    let { t, s } = st;
    for (const step of [Math.max(4, span / 8), 4, 2, 1, 0.5]) {
      for (let moved = true, n = 0; moved && n < 40; n += 1) {
        moved = false;
        const da = step / Math.max(20, span);
        for (const [dx, dy, dr] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [1, 1, 0], [1, -1, 0], [-1, 1, 0], [-1, -1, 0], [0, 0, 1], [0, 0, -1]]) {
          const u = { ...t, cx: t.cx + dx * step, cy: t.cy + dy * step, angle: t.angle + dr * da };
          const v = score(u);
          if (v > s + 1e-7) { t = u; s = v; moved = true; }
        }
      }
    }
    const m = match(t);
    if (!best || s + 0.5 * (m ?? 0) > best.s + 0.5 * (best.m ?? 0)) best = { t, s, m };
  }
  if (!best) return null;
  const count = new Map();
  let on = 0;
  for (const p of pts) { const l = hit(place(best.t, p), lots); if (l) { on += 1; count.set(l.id, (count.get(l.id) || 0) + 1); } }
  if (!on) return null;
  const lotIds = [...count.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  return {
    placement: { pcx: pc.x, pcy: pc.y, cx: best.t.cx, cy: best.t.cy, angle: best.t.angle, flip: best.t.flip, scale: mpu, sx: mpu, sy: mpu },
    lotId: lotIds[0], lotIds, fit: on / pts.length, buildingFit: best.m,
  };
}

/** Metres per plan unit of a hand-built plan (the builder works in metres). */
export function handMetresPerUnit(calibration) {
  const H = calibration?.handBuilt?.frame?.H;
  return H > 0 ? H / 100 : null;
}

/** A saved automatic placement ({ lat, lon, angle, flip, mpu, pcx, pcy }) on a map loaded for `bounds`, with staff adjustments. */
export function autoToPlacement(auto, bounds, adjust = {}) {
  const lat0 = (bounds.minlat + bounds.maxlat) / 2, lon0 = (bounds.minlon + bounds.maxlon) / 2;
  const kx = 111320 * Math.cos((lat0 * Math.PI) / 180), ky = 110540;
  const k = (adjust.size || 1) * auto.mpu;
  return {
    pcx: auto.pcx, pcy: auto.pcy, cx: (auto.lon - lon0) * kx + (adjust.dx || 0), cy: -(auto.lat - lat0) * ky + (adjust.dy || 0),
    angle: auto.angle + ((adjust.rot || 0) * Math.PI) / 2 + tiltOf(adjust), flip: Boolean(auto.flip) !== Boolean(adjust.flip), scale: k, sx: k, sy: k,
  };
}

/** A placement found on a map loaded for `bounds` -> the form saved with the lot (latitude/longitude, so any later map of the place agrees). */
export function placementToAuto(pl, bounds) {
  const lat0 = (bounds.minlat + bounds.maxlat) / 2, lon0 = (bounds.minlon + bounds.maxlon) / 2;
  const kx = 111320 * Math.cos((lat0 * Math.PI) / 180), ky = 110540;
  return { lat: lat0 - pl.cy / ky, lon: lon0 + pl.cx / kx, angle: pl.angle, flip: pl.flip, mpu: pl.sx, pcx: pl.pcx, pcy: pl.pcy };
}

/** A found placement is this place's lot: its spaces on the parking and (when buildings were drawn) its buildings on the map's buildings. */
export const fitsPlace = (r) => Boolean(r) && r.fit >= 0.5 && (r.buildingFit === null || r.buildingFit >= 0.5);

/**
 * A plan placed by two taps on the map: where its top-left corner (plan 0,0)
 * and top-right corner (plan width,0) are (campus metres). The plan keeps its
 * shape (one scale), turned to the line between the taps, its height below it.
 */
export function placementFromCorners(a, b, width, height) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const len = Math.hypot(dx, dy);
  if (!(len > 0.5) || !(width > 0) || !(height > 0)) return null;
  const s = len / width, angle = Math.atan2(dy, dx);
  const c = Math.cos(angle), sn = Math.sin(angle);
  const hx = (width / 2) * s, hy = (height / 2) * s; // from the top-left corner to the centre, before turning
  return { pcx: width / 2, pcy: height / 2, cx: a.x + hx * c - hy * sn, cy: a.y + hx * sn + hy * c, angle, flip: false, scale: s, sx: s, sy: s };
}
