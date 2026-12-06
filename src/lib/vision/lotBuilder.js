// "Build a lot by hand": a lot plan from a few numbers (spaces per row, where
// the building and the entrance are), for lots without a camera picture yet.
// Rows go back to back in pairs with a drive lane between pairs (as most lots
// are laid out); a last single row backs onto the building. A side road runs
// from the entrance past every lane, a loop joins the lanes at the far end,
// and the spaces closest to the building's door can be accessible.
// Sizes are real: a space 2.6 x 5.2 m, lanes 7 m wide.
import { makeStallRow, normalizeCalibration } from "./lot.js";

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

/**
 * sections: lots side by side, the first by the building and the entrance:
 * [{ counts: spaces per row (farthest from the building first), stretch:
 * shorter rows are spread over the section's full width }]. (counts alone =
 * one section.) buildingSide: "bottom" | "top"; entranceSide: "left" |
 * "right". Returns a lot plan (calibration) for the Lot plan and Driver tabs,
 * or null when no row has a space.
 */
export function buildLot({ sections = null, counts = [], stretch = false, buildingSide = "bottom", entranceSide = "left", accessible = 2, buildingName = "Main building" } = {}) {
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
  const W = x + MARGIN;
  const first = laid[0];
  const buildingTop = first.bottom + BUILDING_GAP;
  const H = Math.max(buildingTop + BUILDING_DEPTH, ...laid.map((l) => l.bottom)) + MARGIN;
  const bx0 = first.x0 + first.rowLen * 0.3, bx1 = first.x0 + first.rowLen * 0.7;

  const flipX = entranceSide === "right", flipY = buildingSide === "top";
  const P = (px, py) => ({ x: ((flipX ? W - px : px) / W) * 100, y: ((flipY ? H - py : py) / H) * 100 });

  let rowIndex = 0;
  const stalls = laid.flatMap((sec) => sec.placed.flatMap((r) => {
    const len = sec.stretch ? sec.rowLen : r.count * SW;
    // Front-left, front-right, back-right, back-left (the front faces the lane).
    return makeStallRow([P(sec.x0, r.front), P(sec.x0 + len, r.front), P(sec.x0 + len, r.back), P(sec.x0, r.back)], r.count, letter(rowIndex++));
  }));
  const door = P((bx0 + bx1) / 2, buildingTop);
  // Accessible: the spaces closest to the door.
  const centre = (st) => ({ x: st.poly.reduce((t, q) => t + q.x, 0) / 4, y: st.poly.reduce((t, q) => t + q.y, 0) / 4 });
  const near = [...stalls].sort((a, b) => Math.hypot(centre(a).x - door.x, centre(a).y - door.y) - Math.hypot(centre(b).x - door.x, centre(b).y - door.y));
  near.slice(0, Math.max(0, Math.min(stalls.length, Math.round(accessible) || 0))).forEach((st) => { st.kind = "accessible"; });

  const topY = first.laneYs[0]; // every section starts at the same top lane
  const last = (l) => l.laneYs[l.laneYs.length - 1];
  const lanes = [
    // Side road: from the entrance (lot edge on the building's side) up to the top lane.
    { id: "lane-side", points: [P(sideX, H), P(sideX, topY)] },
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
  return normalizeCalibration({
    view: "overhead",
    aspect: W / H,
    stalls,
    lanes,
    entrance: P(sideX, H), // the end of the side road, so the route starts driving into the lot
    building: { ...door, name: buildingName || "Main building" },
    footprints: [{ id: "building", points: [P(bx0, buildingTop), P(bx1, buildingTop), P(bx1, buildingTop + BUILDING_DEPTH), P(bx0, buildingTop + BUILDING_DEPTH)] }],
    handBuilt: { sections: secs.map((sec) => ({ counts: sec.rows, stretch: sec.stretch })), buildingSide, entranceSide, accessible, buildingName, widthM: Math.round(W), lengthM: Math.round(H) },
  });
}

// Your mosque, counted from its aerial view: the main lot (a double row of
// 41 + 41, and about 25 along the mosque, spread over the whole row) and the
// big lot to the east (about 91 x 66 m: three double rows of about 29).
export const MOSQUE_PRESET = {
  sections: [{ counts: [41, 41, 25], stretch: true }, { counts: [29, 29, 29, 29, 29, 29], stretch: false }],
  buildingSide: "bottom", entranceSide: "left", accessible: 4, buildingName: "Mosque",
};
