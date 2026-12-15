// "Build a lot by hand": a lot plan from a few numbers (spaces per row, where
// the building and the entrance are), for lots without a camera picture yet.
// Rows go back to back in pairs with a drive lane between pairs (as most lots
// are laid out); a last single row backs onto the building. A side road runs
// from the entrance past every lane, a loop joins the lanes at the far end,
// and the spaces closest to the building's door can be accessible.
// Sizes are real: a space 2.6 x 5.2 m, lanes 7 m wide.
import { makeStallRow, normalizeCalibration } from "./lot.js";
import { inPolygon, layoutLot, layoutToCalibration, longAxis } from "./autoLayout.js";

const SW = 2.6; // space width (m)
const SD = 5.2; // space depth (m)
const LANE = 7; // drive lane width (m)
const MARGIN = 2;
const BUILDING_GAP = 4; // walkway between the last row and the building
const BUILDING_DEPTH = 10;

const letter = (i) => (i < 26 ? String.fromCharCode(65 + i) : `${String.fromCharCode(64 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`);
const cleanCounts = (counts) => (counts || []).map((n) => Math.max(0, Math.min(200, Math.round(Number(n) || 0)))).filter((n) => n > 0);

// One section's rows, top to bottom (building side down): rows back to back in
// pairs, a lane above each pair and after it; a last single row faces the
// lane above it. y = top of the section.
function layoutSection(rows, y) {
  const laneYs = [y + LANE / 2];
  const placed = []; // { count, front, back }: the front edge faces its lane
  y += LANE;
  for (let i = 0; i < rows.length;) {
    if (i + 1 < rows.length) {
      placed.push({ count: rows[i], front: y, back: y + SD });
      placed.push({ count: rows[i + 1], front: y + 2 * SD, back: y + SD });
      y += 2 * SD;
      laneYs.push(y + LANE / 2);
      y += LANE;
      i += 2;
    } else {
      placed.push({ count: rows[i], front: y, back: y + SD });
      y += SD;
      i += 1;
    }
  }
  return { laneYs, placed, bottom: y };
}

const rectPts = (x0, y0, x1, y1) => [{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }];
const centreOf = (pts) => ({ x: pts.reduce((t, p) => t + p.x, 0) / pts.length, y: pts.reduce((t, p) => t + p.y, 0) / pts.length });
function closestOnPolygon(p, poly) {
  let best = null, bd = Infinity;
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy || 1;
    const t = Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L));
    const q = { x: a.x + dx * t, y: a.y + dy * t };
    const d = Math.hypot(q.x - p.x, q.y - p.y);
    if (d < bd) { bd = d; best = q; }
  }
  return { point: best, d: bd };
}
const cleanBuildings = (list) => (Array.isArray(list) ? list : [])
  .map((b, i) => ({ id: String(b?.id || `b${i + 1}`), name: String(b?.name || "").slice(0, 40), points: (b?.points || []).filter((p) => Number.isFinite(p?.x) && Number.isFinite(p?.y)).map((p) => ({ x: p.x, y: p.y })) }))
  .filter((b) => b.points.length >= 3);

/**
 * sections: lots side by side, the first by the building and the entrance:
 * [{ counts: spaces per row (farthest from the building first), stretch:
 * shorter rows are spread over the section's full width }]. (counts alone =
 * one section.) buildingSide: "bottom" | "top"; entranceSide: "left" |
 * "right". buildings: [{ id, name, points }] in metres in the builder's frame
 * (x right, y down, before any flip; rows start at 0,0); the first is where
 * people walk to. null = one building below the first lot, named
 * buildingName. door: where people go in ({ x, y } metres), null = the side
 * of the main building nearest the spaces.
 * Returns a lot plan (calibration) for the Lot plan and Driver tabs, or null
 * when no row has a space. Its handBuilt.frame turns the plan's percentages
 * back into builder metres (for editing on the preview).
 */
export function buildLot({ sections = null, counts = [], stretch = false, buildingSide = "bottom", entranceSide = "left", accessible = 2, buildingName = "Main building", buildings = null, door = null, entrances = null } = {}) {
  const secs = (sections || [{ counts, stretch }]).map((sec) => ({ rows: cleanCounts(sec.counts), stretch: Boolean(sec.stretch) })).filter((sec) => sec.rows.length);
  if (!secs.length) return null;
  const sideX = MARGIN + LANE / 2; // side road from the entrance, centre line
  // Left to right: each section's rows, then its loop lane (shared with the
  // next section as the lane joining them).
  let x = MARGIN + LANE;
  const laid = secs.map((sec) => {
    const rowLen = Math.max(...sec.rows) * SW;
    const out = { ...sec, x0: x, rowLen, ...layoutSection(sec.rows, MARGIN) };
    out.loopX = x + rowLen + LANE / 2;
    x += rowLen + LANE;
    return out;
  });
  const first = laid[0];
  const buildingTop = first.bottom + BUILDING_GAP;
  // The lot itself: rows, lanes, and the entrance at the end of the side road.
  const lotW = x + MARGIN;
  const lotH = Math.max(buildingTop + BUILDING_DEPTH, ...laid.map((l) => l.bottom)) + MARGIN;
  const bx0 = first.x0 + first.rowLen * 0.3, bx1 = first.x0 + first.rowLen * 0.7;
  const auto = !Array.isArray(buildings);
  const blds = auto
    ? [{ id: "main", name: buildingName || "Main building", points: rectPts(bx0, buildingTop, bx1, buildingTop + BUILDING_DEPTH), auto: true }]
    : cleanBuildings(buildings);

  // The whole picture: the lot and every building around it.
  const allPts = [{ x: 0, y: 0 }, { x: lotW, y: lotH }, ...blds.flatMap((b) => b.points)];
  const minX = Math.min(...allPts.map((p) => p.x)) - (auto ? 0 : MARGIN), minY = Math.min(...allPts.map((p) => p.y)) - (auto ? 0 : MARGIN);
  const maxX = Math.max(...allPts.map((p) => p.x)) + (auto ? 0 : MARGIN), maxY = Math.max(...allPts.map((p) => p.y)) + (auto ? 0 : MARGIN);
  const W = maxX - minX, H = maxY - minY;
  const flipX = entranceSide === "right", flipY = buildingSide === "top";
  const P = (px, py) => {
    const u = px - minX, v = py - minY;
    return { x: ((flipX ? W - u : u) / W) * 100, y: ((flipY ? H - v : v) / H) * 100 };
  };
  const Pp = (p) => P(p.x, p.y);

  let rowIndex = 0;
  const stallsM = []; // centres in metres, for the door and accessible spaces
  const stalls = laid.flatMap((sec) => sec.placed.flatMap((r) => {
    const len = sec.stretch ? sec.rowLen : r.count * SW;
    for (let i = 0; i < r.count; i += 1) stallsM.push({ x: sec.x0 + (len / r.count) * (i + 0.5), y: (r.front + r.back) / 2 });
    // Front-left, front-right, back-right, back-left (the front faces the lane).
    return makeStallRow([P(sec.x0, r.front), P(sec.x0 + len, r.front), P(sec.x0 + len, r.back), P(sec.x0, r.back)], r.count, letter(rowIndex++));
  }));
  // The door: given, or the main building's side nearest the spaces (the
  // middle of the ten closest spaces, then the nearest point of the outline).
  const main = blds[0] || null;
  let doorM = door && Number.isFinite(door.x) && Number.isFinite(door.y) ? { x: door.x, y: door.y } : null;
  if (!doorM && main) {
    if (main.auto) doorM = { x: (bx0 + bx1) / 2, y: buildingTop };
    else {
      const near = [...stallsM].sort((a, b) => closestOnPolygon(a, main.points).d - closestOnPolygon(b, main.points).d).slice(0, 10);
      doorM = closestOnPolygon(centreOf(near), main.points).point;
    }
  }
  const doorP = doorM ? P(doorM.x, doorM.y) : null;
  // Accessible: the spaces closest to the door.
  if (doorM) {
    const order = stalls.map((st, i) => ({ st, d: Math.hypot(stallsM[i].x - doorM.x, stallsM[i].y - doorM.y) })).sort((a, b) => a.d - b.d);
    order.slice(0, Math.max(0, Math.min(stalls.length, Math.round(accessible) || 0))).forEach(({ st }) => { st.kind = "accessible"; });
  }

  const gates = (Array.isArray(entrances) ? entrances : []).filter((p) => Number.isFinite(p?.x) && Number.isFinite(p?.y)).map((p) => ({ x: p.x, y: p.y }));
  const topY = first.laneYs[0]; // every section starts at the same top lane
  const last = (l) => l.laneYs[l.laneYs.length - 1];
  const lanes = [
    // Side road: from the entrance (lot edge on the building's side) up to the top lane.
    { id: "lane-side", points: [P(sideX, lotH), P(sideX, topY)] },
    // The top lane runs through every section.
    { id: "lane-top", points: [P(sideX, topY), P(laid[laid.length - 1].loopX, topY)] },
  ];
  laid.forEach((sec, k) => {
    const leftX = k === 0 ? sideX : laid[k - 1].loopX;
    sec.laneYs.slice(1).forEach((ly, i) => lanes.push({ id: `lane-${k + 1}-${i + 1}`, points: [P(leftX, ly), P(sec.loopX, ly)] }));
    // The section's loop at its far side, down to the lowest lane it meets.
    const down = Math.max(last(sec), k + 1 < laid.length ? last(laid[k + 1]) : topY);
    if (down > topY) lanes.push({ id: `lane-loop-${k + 1}`, points: [P(sec.loopX, topY), P(sec.loopX, down)] });
  });
  // The side road also reaches the first section's lower lanes.
  if (last(first) > topY) lanes.push({ id: "lane-side-up", points: [P(sideX, topY), P(sideX, last(first))] });
  const mainName = (main?.name || buildingName || "Main building").trim() || "Main building";
  return normalizeCalibration({
    view: "overhead",
    aspect: W / H,
    stalls,
    lanes,
    entrance: P(sideX, lotH), // the end of the side road, so the route starts driving into the lot
    // Ways in placed by staff (metres): the first is the main one.
    ...(gates.length ? { entrances: gates.map(Pp) } : {}),
    building: doorP ? { ...doorP, name: mainName } : null,
    // The other named buildings: places drivers can pick to walk to.
    buildings: blds.slice(1).filter((b) => b.name.trim()).map((b) => ({ id: `bld-${b.id}`, name: b.name.trim(), ...Pp(centreOf(b.points)) })),
    footprints: blds.map((b) => ({ id: `building-${b.id}`, points: b.points.map(Pp) })),
    handBuilt: {
      sections: secs.map((sec) => ({ counts: sec.rows, stretch: sec.stretch })), buildingSide, entranceSide, accessible, buildingName: mainName,
      buildings: auto ? null : blds, door: door && doorM ? doorM : null,
      entrances: gates.length ? gates : null, entranceAt: { x: sideX, y: lotH },
      // Every building as drawn (also the automatic one), and the frame that
      // turns the plan's % back into builder metres.
      drawn: blds.map((b) => ({ ...b, auto: Boolean(b.auto) })), doorAt: doorM,
      frame: { minX, minY, W, H, flipX, flipY },
      widthM: Math.round(W), lengthM: Math.round(H),
    },
  });
}

/**
 * "Build it inside the lot's shape": rows of spaces laid inside the lot's
 * real outline from the map (metres), steered by staff.
 *  shape: { outer, holes?, buildings?: [{ outer, name }] } (map metres)
 *  turn: degrees added to the automatic row direction (the lot's long side)
 *  shift: metres the rows slide across the lot (null = where most fit)
 *  width / depth / lane: space and lane sizes in metres
 *  removed: [{ x, y }] map metres: spaces staff tapped away (islands, trees)
 *  entrance: { x, y } map metres where cars drive in (null = the end of the first lane)
 *  accessible: how many spaces nearest the door are accessible
 * Returns a lot plan whose handBuilt.onMap says exactly where it sits on the
 * map (centre in map metres, angle, metres per plan unit), or null.
 */
export function buildInShape({ shape, turn = 0, shift = null, width = SW, depth = SD, lane = LANE, removed = [], entrance = null, accessible = 2 } = {}) {
  const outer = shape?.outer || [];
  if (outer.length < 3) return null;
  const angle = longAxis(outer) + (turn * Math.PI) / 180;
  const sizes = { stallW: clamp(width, 2.2, 3.5), stallD: clamp(depth, 4.2, 6.5), aisle: clamp(lane, 3.5, 10) };
  const layout = layoutLot({ outer, holes: shape.holes || [] }, { buildings: shape.buildings || [], angle, phase: shift === null ? null : Number(shift) || 0, ...sizes });
  if (!layout) return null;
  const mid = (st) => centreOf(st.poly);
  const gone = (st) => removed.some((r) => Math.hypot(mid(st).x - r.x, mid(st).y - r.y) < sizes.stallW * 0.6);
  const kept = { ...layout, stalls: layout.stalls.filter((st) => !gone(st)) };
  if (!kept.stalls.length) return null;
  const gate = entrance && Number.isFinite(entrance.x) ? entrance : null;
  const { calibration, placement } = layoutToCalibration(kept, gate, [...outer, ...(shape.buildings || []).flatMap((b) => b.outer || [])]);
  const c = Math.cos(layout.angle), s = Math.sin(layout.angle);
  const { minX, minY, W, H } = calibration.handBuilt.frame;
  const P = (p) => ({ x: (((p.x * c + p.y * s) - minX) / W) * 100, y: (((-p.x * s + p.y * c) - minY) / H) * 100 });
  // The building people walk to: the nearest one to the spaces, its side facing them.
  const all = kept.stalls.map(mid);
  const middle = centreOf(all);
  const near = (shape.buildings || []).filter((b) => b.outer?.length >= 3)
    .map((b) => ({ b, d: closestOnPolygon(middle, b.outer).d })).sort((a, b) => a.d - b.d)[0];
  const doorM = near && near.d < 150 ? closestOnPolygon(middle, near.b.outer).point : null;
  const stalls = calibration.stalls.map((st, i) => ({ ...st, m: all[i] }));
  if (doorM) {
    stalls.map((st) => ({ st, d: Math.hypot(st.m.x - doorM.x, st.m.y - doorM.y) })).sort((a, b) => a.d - b.d)
      .slice(0, Math.max(0, Math.round(accessible) || 0)).forEach(({ st }) => { st.kind = "accessible"; });
  }
  const name = (near?.b?.name || "").trim();
  return normalizeCalibration({
    ...calibration,
    stalls: stalls.map(({ m: _m, ...st }) => st),
    building: doorM ? { ...P(doorM), name: name || "Building" } : null,
    footprints: (shape.buildings || []).filter((b) => b.outer?.length >= 3).map((b, i) => ({ id: `building-${i + 1}`, points: b.outer.map(P) })),
    handBuilt: {
      inShape: { turn, shift, width: sizes.stallW, depth: sizes.stallD, lane: sizes.aisle, removed, entrance: gate, accessible },
      outline: outer.map(P), holes: (shape.holes || []).map((h) => h.map(P)),
      frame: calibration.handBuilt.frame, angle: layout.angle,
      // Where it sits on the map (map metres; the caller turns it into lat/lon).
      onMap: { centre: placement.centre, angle: placement.angle, mpu: placement.mpu, pcx: placement.pcx, pcy: placement.pcy },
      widthM: Math.round(W), lengthM: Math.round(H),
    },
  });
}

/** A point on the plan (%) of buildInShape back to map metres. */
export function shapePlanToMetres(q, hb) {
  const { minX, minY, W, H } = hb.frame;
  const u = minX + (q.x / 100) * W, v = minY + (q.y / 100) * H;
  const c = Math.cos(hb.angle), s = Math.sin(hb.angle);
  return { x: u * c - v * s, y: u * s + v * c };
}
export { inPolygon };
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Number(v) || lo));

/** A point on the plan (%) back to builder metres, with handBuilt.frame. */
export function planToMetres(q, frame) {
  const u = (q.x / 100) * frame.W, v = (q.y / 100) * frame.H;
  return { x: (frame.flipX ? frame.W - u : u) + frame.minX, y: (frame.flipY ? frame.H - v : v) + frame.minY };
}

// Your mosque, counted and traced from its aerial view (about 0.165 m per
// pixel of the screenshot): the main lot (a double row of 41 + 41, and about
// 25 along the mosque, spread over the whole row), the big lot to the east
// (three double rows of about 29), and the buildings around them: the mosque
// (with its courtyard left open), the white building west of it and the
// building to the north. Names other than the mosque are placeholders.
export const MOSQUE_PRESET = {
  sections: [{ counts: [41, 41, 25], stretch: true }, { counts: [29, 29, 29, 29, 29, 29], stretch: false }],
  buildingSide: "bottom", entranceSide: "left", accessible: 4, buildingName: "Mosque",
  buildings: [
    { id: "mosque", name: "Mosque", points: [
      { x: 29.6, y: 37.7 }, { x: 50.3, y: 37.7 }, { x: 50.3, y: 69.9 }, { x: 70.9, y: 69.9 }, { x: 70.9, y: 55 }, { x: 82.4, y: 55 },
      { x: 82.4, y: 96.3 }, { x: 70.9, y: 96.3 }, { x: 70.9, y: 91.3 }, { x: 19.7, y: 91.3 }, { x: 19.7, y: 69.9 }, { x: 29.6, y: 69.9 },
    ] },
    { id: "west", name: "West building", points: [{ x: 10, y: 39.3 }, { x: 29.3, y: 39.3 }, { x: 29.3, y: 66.6 }, { x: 10, y: 66.6 }] },
    { id: "north", name: "North building", points: [
      { x: 82.4, y: -61.3 }, { x: 95.6, y: -61.3 }, { x: 95.6, y: -20.9 }, { x: 85.7, y: -20.9 }, { x: 85.7, y: -16.8 }, { x: 79.1, y: -16.8 }, { x: 79.1, y: -34.1 }, { x: 82.4, y: -34.1 },
    ] },
  ],
};
