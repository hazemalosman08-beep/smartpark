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

const letter = (i) => String.fromCharCode(65 + i);

/**
 * counts: spaces in each row, from the row farthest from the building to the
 * nearest (e.g. [41, 41, 24]). buildingSide: "bottom" | "top"; entranceSide:
 * "left" | "right". Returns a lot plan (calibration) for the Lot plan and
 * Driver tabs, or null when no row has a space.
 */
export function buildLot({ counts = [], buildingSide = "bottom", entranceSide = "left", accessible = 2, buildingName = "Main building" } = {}) {
  const rows = counts.map((n) => Math.max(0, Math.min(200, Math.round(Number(n) || 0)))).filter((n) => n > 0);
  if (!rows.length) return null;
  const rowLen = Math.max(...rows) * SW;
  const sideX = MARGIN + LANE / 2; // side road (entrance side), centre line
  const x0 = MARGIN + LANE; // rows start here
  const farX = x0 + rowLen + LANE / 2; // loop at the far end, centre line
  const W = x0 + rowLen + LANE + MARGIN;

  // Top to bottom (building at the bottom, entrance on the left; flipped after).
  const laneYs = [];
  const placed = []; // { count, front, back }: front edge faces its lane
  let y = MARGIN;
  laneYs.push(y + LANE / 2);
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
  const buildingTop = y + BUILDING_GAP;
  const H = buildingTop + BUILDING_DEPTH + MARGIN;
  const bx0 = x0 + rowLen * 0.3, bx1 = x0 + rowLen * 0.7;

  const flipX = entranceSide === "right", flipY = buildingSide === "top";
  const P = (x, yy) => ({ x: ((flipX ? W - x : x) / W) * 100, y: ((flipY ? H - yy : yy) / H) * 100 });

  const stalls = placed.flatMap((r, i) => {
    const len = r.count * SW;
    // Front-left, front-right, back-right, back-left (the front faces the lane).
    return makeStallRow([P(x0, r.front), P(x0 + len, r.front), P(x0 + len, r.back), P(x0, r.back)], r.count, letter(i));
  });
  const door = P((bx0 + bx1) / 2, buildingTop);
  // Accessible: the spaces closest to the door.
  const centre = (s) => ({ x: s.poly.reduce((t, p) => t + p.x, 0) / 4, y: s.poly.reduce((t, p) => t + p.y, 0) / 4 });
  const near = [...stalls].sort((a, b) => Math.hypot(centre(a).x - door.x, centre(a).y - door.y) - Math.hypot(centre(b).x - door.x, centre(b).y - door.y));
  near.slice(0, Math.max(0, Math.min(stalls.length, Math.round(accessible) || 0))).forEach((s) => { s.kind = "accessible"; });

  const lastLane = laneYs[laneYs.length - 1];
  const lanes = [
    // Side road: from the entrance (lot edge on the building's side) past every lane.
    { id: "lane-side", points: [P(sideX, H), P(sideX, laneYs[0])] },
    ...laneYs.map((ly, i) => ({ id: `lane-${i + 1}`, points: [P(sideX, ly), P(farX, ly)] })),
    ...(laneYs.length > 1 ? [{ id: "lane-loop", points: [P(farX, laneYs[0]), P(farX, lastLane)] }] : []),
  ];
  return normalizeCalibration({
    view: "overhead",
    aspect: W / H,
    stalls,
    lanes,
    entrance: P(sideX, H), // the end of the side road, so the route starts driving into the lot
    building: { ...door, name: buildingName || "Main building" },
    footprints: [{ id: "building", points: [P(bx0, buildingTop), P(bx1, buildingTop), P(bx1, buildingTop + BUILDING_DEPTH), P(bx0, buildingTop + BUILDING_DEPTH)] }],
    handBuilt: { counts: rows, buildingSide, entranceSide, accessible, buildingName, widthM: Math.round(W), lengthM: Math.round(H) },
  });
}

// Your mosque's main lot, counted from its aerial view: a double row (41 + 41)
// and a row of 24 along the building, entrance road on the west side.
export const MOSQUE_PRESET = { counts: [41, 41, 24], buildingSide: "bottom", entranceSide: "left", accessible: 4, buildingName: "Mosque" };
