// A simulated lot in the app's own lot format (a measured ground plan in
// metres), so the app's 3D view (Guide3D / LotScene) can draw it.
import { deriveLot } from "../../vision/lot.js";
import { AISLE, LANE, SPACE_L, SPACE_W } from "./lotGen.js";

export function simLotToApp(lot) {
  const half = SPACE_W / 2, L = SPACE_L / 2;
  const stalls = lot.spaces.map((s) => {
    // side 0 faces the aisle above (front edge up), side 1 the aisle below
    const f = s.side ? 1 : -1;
    const fy = s.y + f * L, by = s.y - f * L;
    const row = s.zone.match(/^[A-Z]+/)?.[0] || "A";
    return { id: s.id, row, index: s.idx + 1, label: `${row}${s.idx + 1}`, poly: [{ x: s.x - half, y: fy }, { x: s.x + half, y: fy }, { x: s.x + half, y: by }, { x: s.x - half, y: by }] };
  });
  // aisles: above every north row and below every south row; drive lanes down the sides and between sections
  const ys = [...new Set(lot.spaces.map((s) => +(s.side ? s.y + L + AISLE / 2 : s.y - L - AISLE / 2).toFixed(2)))];
  const lanes = ys.map((y, i) => ({ id: `aisle-${i}`, points: [{ x: LANE / 2, y }, { x: lot.W - LANE / 2, y }] }));
  const xs = [LANE / 2, lot.W - LANE / 2];
  for (let c = 1; c < lot.sectionsAcross; c += 1) xs.push(LANE + c * (lot.perRow * SPACE_W + LANE) - LANE / 2);
  xs.forEach((x, i) => lanes.push({ id: `lane-${i}`, points: [{ x, y: LANE / 2 }, { x, y: lot.H - LANE / 2 }] }));
  const gate = lot.gates[0];
  // The 3D view looks up the map from its bottom edge. Turn the lot half way
  // round when the entrance is at the top, so the screen shows the lot the
  // way a driver coming in sees it (their left is the screen's left).
  const turn = gate.y < lot.H / 2;
  const t = (p) => (turn ? { x: lot.W - p.x, y: lot.H - p.y } : { x: p.x, y: p.y });
  for (const s of stalls) s.poly = s.poly.map(t);
  for (const l of lanes) l.points = l.points.map(t);
  return deriveLot({
    ground: { quad: [{ x: 0, y: 0 }, { x: lot.W, y: 0 }, { x: lot.W, y: lot.H }, { x: 0, y: lot.H }], width: lot.W, length: lot.H },
    stalls, lanes, entrances: lot.gates.map(t), entrance: t(gate),
  });
}

/** The engine's state of each space as the app's statuses (free / occupied / unknown). */
export function appStatuses(engine, ids, now) {
  const m = new Map();
  for (const id of ids) {
    const st = engine.stateOf(id, now);
    m.set(id, { status: st === "verified-available" || st === "likely-available" ? "free" : st === "verified-occupied" || st === "likely-occupied" ? "occupied" : "unknown" });
  }
  return m;
}
