// Automatic lot layout: a parking lot's spaces estimated from the map alone
// (no camera, no aerial picture, no paid service).
//
// From the lot's outline (OpenStreetMap amenity=parking) and, when mapped, its
// drive aisles (highway=service + service=parking_aisle), it lays standard
// spaces (2.6 x 5.2 m, 90°) in double rows either side of 7 m aisles, turned to
// the aisles (or to the lot's long side), and keeps only spaces wholly inside
// the outline and clear of buildings. Spaces mapped one by one
// (amenity=parking_space) are used as they are instead.
//
// It is an ESTIMATE: real lots have islands, angled spaces and painted
// layouts a map doesn't show. Staff should check it and fix it in the lot
// builder; the app labels it "estimated".
//
// Everything is in local metres (x east, y south), as from osm.js.

export const STALL_W = 2.6;
export const STALL_D = 5.2;
export const AISLE = 7;
const EDGE = 0.6; // kept clear of the lot's edge (kerb)
const STEP = 0.2; // how finely a row is searched for room

// --- small geometry -------------------------------------------------------

export function inPolygon(p, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

function distToSegment(p, a, b) {
  const dx = b.x - a.x, dy = b.y - a.y;
  const L = dx * dx + dy * dy;
  const t = L ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L)) : 0;
  return Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy));
}

function bbox(poly) {
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const p of poly) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); }
  return { x0, x1, y0, y1 };
}

/** The stretches [u0, u1] of a horizontal line v that are inside a polygon given as {u, v} points. */
function lineRoom(poly, v) {
  const xs = [];
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const a = poly[i], b = poly[j];
    if ((a.v > v) !== (b.v > v)) xs.push(a.u + ((v - a.v) * (b.u - a.u)) / (b.v - a.v));
  }
  xs.sort((x, y) => x - y);
  const out = [];
  for (let k = 0; k + 1 < xs.length; k += 2) out.push([xs[k], xs[k + 1]]);
  return out;
}

const meet = (A, B) => {
  const out = [];
  for (const [a0, a1] of A) for (const [b0, b1] of B) { const lo = Math.max(a0, b0), hi = Math.min(a1, b1); if (hi > lo) out.push([lo, hi]); }
  return out;
};
const cut = (A, lo, hi) => A.flatMap(([a0, a1]) => (hi <= a0 || lo >= a1 ? [[a0, a1]] : [[a0, lo], [hi, a1]].filter(([x, y]) => y - x > 0)));

/**
 * Room for a row of spaces between lines v=a and v=b: inside the polygon on
 * lines across the band (every metre, so a corner or notch can't slip
 * between them), and every vertex inside the band cut out, each stretch kept
 * EDGE clear of the ends.
 */
function rowRoom(poly, a, b, stallW = STALL_W) {
  const n = Math.max(2, Math.ceil(b - a));
  let room = lineRoom(poly, a + 1e-6);
  for (let k = 1; k <= n; k += 1) room = meet(room, lineRoom(poly, a + ((b - a) * k) / n - (k === n ? 1e-6 : 0)));
  // A vertex poking into the band from the side (a notch) blocks the spaces around it.
  for (const p of poly) if (p.v > a && p.v < b) room = room.flatMap(([x0, x1]) => (p.u > x0 && p.u < x1 ? [[x0, p.u], [p.u, x1]] : [[x0, x1]]));
  return room.map(([x0, x1]) => [x0 + EDGE, x1 - EDGE]).filter(([x0, x1]) => x1 - x0 >= stallW);
}

const area = (poly) => Math.abs(poly.reduce((s, p, i) => { const q = poly[(i + 1) % poly.length]; return s + p.x * q.y - q.x * p.y; }, 0)) / 2;

function centroid(poly) {
  let x = 0, y = 0;
  for (const p of poly) { x += p.x; y += p.y; }
  return { x: x / poly.length, y: y / poly.length };
}

/** The angle of the longest side of the outline's smallest bounding rectangle. */
export function longAxis(poly) {
  let best = null;
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const ang = Math.atan2(b.y - a.y, b.x - a.x);
    const c = Math.cos(ang), s = Math.sin(ang);
    let u0 = Infinity, u1 = -Infinity, v0 = Infinity, v1 = -Infinity;
    for (const p of poly) { const u = p.x * c + p.y * s, v = -p.x * s + p.y * c; u0 = Math.min(u0, u); u1 = Math.max(u1, u); v0 = Math.min(v0, v); v1 = Math.max(v1, v); }
    const ar = (u1 - u0) * (v1 - v0);
    if (!best || ar < best.ar) best = { ar, ang: u1 - u0 >= v1 - v0 ? ang : ang + Math.PI / 2 };
  }
  return best ? best.ang : 0;
}

/** The main direction of the aisles inside the lot (length-weighted, mod 180°). */
function aisleAxis(aisles) {
  let sx = 0, sy = 0;
  for (const a of aisles) for (let i = 1; i < a.length; i += 1) {
    const dx = a[i].x - a[i - 1].x, dy = a[i].y - a[i - 1].y, L = Math.hypot(dx, dy);
    if (!L) continue;
    const t = 2 * Math.atan2(dy, dx); // doubled: a line has no direction
    sx += L * Math.cos(t); sy += L * Math.sin(t);
  }
  return sx || sy ? Math.atan2(sy, sx) / 2 : null;
}

// --- the layout ------------------------------------------------------------

/** The parts of a polyline inside the lot, as separate pieces (sampled every metre). */
function clipToLot(line, outer) {
  const pieces = [];
  let cur = [];
  for (let i = 1; i < line.length; i += 1) {
    const a = line[i - 1], b = line[i];
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y)));
    for (let k = i === 1 ? 0 : 1; k <= n; k += 1) {
      const p = { x: a.x + ((b.x - a.x) * k) / n, y: a.y + ((b.y - a.y) * k) / n };
      if (inPolygon(p, outer)) cur.push(p);
      else if (cur.length) { pieces.push(cur); cur = []; }
    }
  }
  if (cur.length) pieces.push(cur);
  // Keep the corners only (straight runs collapse to their ends).
  return pieces.filter((pc) => pc.length >= 4).map((pc) => pc.filter((p, j) => {
    if (j === 0 || j === pc.length - 1) return true;
    const q = pc[j - 1], r = pc[j + 1];
    return Math.abs((p.x - q.x) * (r.y - p.y) - (p.y - q.y) * (r.x - p.x)) > 0.05;
  }));
}

/**
 * Lay spaces in a lot.
 *  lot: { outer, holes?, capacity? }   (metres)
 *  opts.buildings: [{ outer }]          (kept clear)
 *  opts.aisles: [[{x,y}...]]           drive aisles (service=parking_aisle) anywhere; those in the lot are used
 *  opts.spaces: [{ outer }]            spaces mapped one by one (amenity=parking_space)
 *  opts.angle: row direction (radians; null = from the aisles or the long side)
 *  opts.phase: where the aisles sit across the rows (metres, 0..module; null = the fullest)
 *  opts.stallW / stallD / aisle: sizes in metres (default 2.6 / 5.2 / 7)
 * Returns { stalls: [{ id, label, row, poly:[FL,FR,BR,BL] }], lanes: [{id, points}], angle, source, capacity }
 * Each poly's first edge (FL-FR) faces the aisle.
 */
export function layoutLot(lot, { buildings = [], aisles = [], spaces = [], angle = null, phase = null, stallW = STALL_W, stallD = STALL_D, aisle = AISLE } = {}) {
  const STALL_W = stallW, STALL_D = stallD, AISLE = aisle; // this lot's sizes
  const outer = lot?.outer || [];
  if (outer.length < 3 || area(outer) < STALL_W * STALL_D * 2) return null;
  const holes = (lot.holes || []).filter((h) => h.length >= 3);
  // Buildings (and holes) that reach into the lot's box: the only ones that can block a space.
  const box = bbox(outer);
  const blocked = [...holes, ...buildings.map((b) => b.outer).filter((o) => o?.length >= 3)]
    .filter((o) => { const b = bbox(o); return b.x0 < box.x1 && b.x1 > box.x0 && b.y0 < box.y1 && b.y1 > box.y0; });

  // 1) Spaces mapped one by one: use those.
  const mapped = spaces.filter((s) => s.outer?.length >= 3 && inPolygon(centroid(s.outer), outer));
  if (mapped.length >= 3 && angle === null) return fromMapped(mapped, outer, aisles, lot.capacity);

  // 2) Generated rows.
  const lotAisles = aisles.flatMap((a) => clipToLot(a, outer)).filter((a) => a.length >= 2);
  const aAx = aisleAxis(lotAisles);
  const angles = angle !== null ? [angle] : aAx !== null ? [aAx] : [longAxis(outer), longAxis(outer) + Math.PI / 2];
  const module = 2 * STALL_D + AISLE; // stall + aisle + stall
  let best = null;
  for (const ang of angles) {
    const c = Math.cos(ang), s = Math.sin(ang);
    const toUV = (p) => ({ u: p.x * c + p.y * s, v: -p.x * s + p.y * c });
    const toXY = (u, v) => ({ x: u * c - v * s, y: u * s + v * c });
    const uv = outer.map(toUV);
    const blockedUV = blocked.map((o) => o.map(toUV));
    const u0 = Math.min(...uv.map((p) => p.u)), u1 = Math.max(...uv.map((p) => p.u));
    const v0 = Math.min(...uv.map((p) => p.v)), v1 = Math.max(...uv.map((p) => p.v));
    // Where the aisles are across the rows: the mapped aisles' own positions,
    // else every phase is tried and the fullest kept.
    // Where the aisles are across the rows: lined up on each mapped aisle
    // running this way, and every other phase too (maps are rough); the fullest wins.
    const along = lotAisles.filter((a) => { const p = toUV(a[0]), q = toUV(a[a.length - 1]); return Math.abs(q.v - p.v) < 0.35 * Math.abs(q.u - p.u); });
    const aisleVs = along.map((a) => toUV(centroid(a)).v);
    const free = Array.from({ length: Math.ceil(module / 0.5) }, (_, i) => i * 0.5);
    const phases = phase !== null ? [((phase % module) + module) % module] : [...aisleVs.map((av) => ((av - v0 - STALL_D - AISLE / 2) % module + module) % module), ...free];
    // A drive aisle's lane (a parked car's middle must be at least half a space plus half a lane from it).
    const onMappedAisle = (p, slack = 0) => lotAisles.some((a) => a.slice(1).some((q, i) => distToSegment(p, a[i], q) < (slack ? STALL_D / 2 + AISLE / 2 - slack : AISLE / 2 + 1)));
    for (const phase of phases) {
      const rows = [];
      // Each module: a row facing down onto the aisle, the aisle, a row facing up.
      for (let top = v0 - module + phase; top < v1; top += module) {
        const aisleV = top + STALL_D + AISLE / 2;
        rows.push({ a: top, b: top + STALL_D, front: "b", aisleV });
        rows.push({ a: top + STALL_D + AISLE, b: top + module, front: "a", aisleV });
      }
      const stalls = [];
      const lanes = [];
      for (const r of rows) {
        if (r.b < v0 || r.a > v1) continue;
        // Where along the row there is room: inside the outline (clear of its edge) on the row's
        // back, middle and front lines, and past every building that reaches into the row.
        let free = rowRoom(uv, r.a - EDGE, r.b + EDGE, STALL_W);
        for (const o of blockedUV) {
          let lo = Infinity, hi = -Infinity, vlo = Infinity, vhi = -Infinity;
          for (const p of o) { lo = Math.min(lo, p.u); hi = Math.max(hi, p.u); vlo = Math.min(vlo, p.v); vhi = Math.max(vhi, p.v); }
          if (vhi > r.a && vlo < r.b) free = cut(free, lo, hi);
        }
        const run = [];
        for (const [fa, fb] of free) {
          let u = fa;
          while (u + STALL_W <= fb + 1e-9) {
            if (!onMappedAisle(toXY(u + STALL_W / 2, (r.a + r.b) / 2), 1.5)) { run.push(u); u += STALL_W; } else u += STEP;
          }
        }
        if (!run.length) continue;
        // The aisle this row opens onto must itself be in the lot (else the row can't be reached).
        const aisleOk = run.filter((ru) => { const p = toXY(ru + STALL_W / 2, r.aisleV); return inPolygon(p, outer) || onMappedAisle(p); });
        if (aisleOk.length < run.length / 2) continue;
        for (const ru of aisleOk) {
          const [fa, ba] = r.front === "b" ? [r.b, r.a] : [r.a, r.b];
          stalls.push({ v: r.aisleV, u: ru, poly: [toXY(ru, fa), toXY(ru + STALL_W, fa), toXY(ru + STALL_W, ba), toXY(ru, ba)] });
        }
        lanes.push({ v: r.aisleV, u0: Math.min(...aisleOk), u1: Math.max(...aisleOk) + STALL_W });
      }
      if (!best || stalls.length > best.stalls.length) best = { ang, stalls, lanes, toXY };
    }
  }
  if (!best || !best.stalls.length) return null;
  // Rows lettered across the lot, spaces numbered along each row.
  // Group by the row's position (front edge across the lot).
  const groups = new Map();
  const c = Math.cos(best.ang), s = Math.sin(best.ang);
  for (const st of best.stalls) {
    const fv = Math.round(((-st.poly[0].x * s + st.poly[0].y * c)) * 10) / 10;
    if (!groups.has(fv)) groups.set(fv, []);
    groups.get(fv).push(st);
  }
  const ordered = [...groups.entries()].sort((a, b) => a[0] - b[0]);
  const stalls = [];
  ordered.forEach(([, list], i) => {
    const row = rowLetter(i);
    list.sort((a, b) => a.u - b.u).forEach((st, j) => stalls.push({ id: `${row}${j + 1}`, label: `${row}${j + 1}`, row, index: j + 1, poly: st.poly.map(r2) }));
  });
  const lanesOut = [...new Map(best.lanes.map((l) => [l.v.toFixed(2), l])).values()].map((l, i) => {
    const merged = best.lanes.filter((m) => m.v.toFixed(2) === l.v.toFixed(2));
    const a = Math.min(...merged.map((m) => m.u0)), b = Math.max(...merged.map((m) => m.u1));
    return { id: `lane-${i + 1}`, points: [best.toXY(a, l.v), best.toXY(b, l.v)].map(r2) };
  });
  return { stalls, lanes: lanesOut, angle: best.ang, source: lotAisles.length ? "outline+aisles" : "outline", capacity: lot.capacity || null };
}

function fromMapped(mapped, outer, aisles, capacity) {
  // Each mapped space: its short side nearest an aisle (or the lot's middle) is the front.
  const mid = centroid(outer);
  const aisleLines = aisles.filter((a) => a.length >= 2);
  const near = (p) => aisleLines.length ? Math.min(...aisleLines.flatMap((a) => a.slice(1).map((q, i) => distToSegment(p, a[i], q)))) : Math.hypot(p.x - mid.x, p.y - mid.y);
  const stalls = mapped.map((sp) => {
    let poly = sp.outer.slice(0, 4);
    if (poly.length < 4) poly = [...poly, poly[poly.length - 1]];
    // Edges 0-1 and 2-3 are short sides if the space is longer across 1-2.
    const e = (i) => Math.hypot(poly[(i + 1) % 4].x - poly[i].x, poly[(i + 1) % 4].y - poly[i].y);
    if (e(0) > e(1)) poly = [poly[1], poly[2], poly[3], poly[0]];
    const f1 = { x: (poly[0].x + poly[1].x) / 2, y: (poly[0].y + poly[1].y) / 2 }, f2 = { x: (poly[2].x + poly[3].x) / 2, y: (poly[2].y + poly[3].y) / 2 };
    if (near(f2) < near(f1)) poly = [poly[2], poly[3], poly[0], poly[1]];
    return { poly: poly.map(r2), c: centroid(poly) };
  });
  // Numbered in reading order (rows of ~3 m).
  stalls.sort((a, b) => Math.round(a.c.y / 3) - Math.round(b.c.y / 3) || a.c.x - b.c.x);
  return {
    stalls: stalls.map((s, i) => ({ id: `S${i + 1}`, label: `S${i + 1}`, row: "S", index: i + 1, poly: s.poly })),
    lanes: aisleLines.flatMap((a) => clipToLot(a, outer)).map((pts, i) => ({ id: `lane-${i + 1}`, points: pts.map(r2) })),
    angle: 0, source: "mapped spaces", capacity: capacity || null,
  };
}

const r2 = (p) => ({ x: Math.round(p.x * 100) / 100, y: Math.round(p.y * 100) / 100 });
const rowLetter = (n) => (n < 26 ? String.fromCharCode(65 + n) : `${String.fromCharCode(65 + Math.floor(n / 26) - 1)}${String.fromCharCode(65 + (n % 26))}`);

/**
 * A layout (metres) -> the calibration the app's lots use (plan %, overhead)
 * and its map placement ({ pcx, pcy, angle, mpu } plus the centre in metres;
 * the caller adds lat/lon). The plan is the layout turned so its rows run
 * left to right.
 */
export function layoutToCalibration(layout, entranceAt = null, extra = []) {
  const c = Math.cos(layout.angle), s = Math.sin(layout.angle);
  const toUV = (p) => ({ x: p.x * c + p.y * s, y: -p.x * s + p.y * c });
  // extra: more points (metres) the plan must show, such as the lot's outline.
  const all = layout.stalls.flatMap((st) => st.poly).concat(layout.lanes.flatMap((l) => l.points), extra, entranceAt ? [entranceAt] : []).map(toUV);
  const pad = 2;
  const minX = Math.min(...all.map((p) => p.x)) - pad, minY = Math.min(...all.map((p) => p.y)) - pad;
  const W = Math.max(...all.map((p) => p.x)) + pad - minX, H = Math.max(...all.map((p) => p.y)) + pad - minY;
  const P = (p) => { const q = toUV(p); return { x: ((q.x - minX) / W) * 100, y: ((q.y - minY) / H) * 100 }; };
  const stalls = layout.stalls.map((st) => ({ ...st, poly: st.poly.map(P) }));
  const lanes = layout.lanes.map((l) => ({ ...l, points: l.points.map(P) }));
  const centreUV = { x: minX + W / 2, y: minY + H / 2 };
  const centre = { x: centreUV.x * c - centreUV.y * s, y: centreUV.x * s + centreUV.y * c };
  const entrance = entranceAt ? P(entranceAt) : lanes[0]?.points[0] || null;
  return {
    calibration: {
      view: "overhead", aspect: W / H, stalls, lanes, entrance, building: null, buildings: [], footprints: [],
      handBuilt: { estimated: true, source: layout.source, frame: { minX, minY, W, H, flipX: false, flipY: false } },
    },
    placement: { pcx: (W / H) * 50, pcy: 50, angle: layout.angle, flip: false, mpu: H / 100, centre },
  };
}
