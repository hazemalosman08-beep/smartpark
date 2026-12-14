// Synthetic parking facilities for the hybrid simulation: N spaces in
// back-to-back double rows (2.7 m x 5.5 m spaces, 7 m aisles), split into
// sections with drive lanes between them, gates on the edge, destinations
// (buildings) around it, existing light poles on the row medians, and
// building roofs that cameras can be mounted on.
// Metres; x east, y south.

export const SPACE_W = 2.7, SPACE_L = 5.5, AISLE = 7, LANE = 9;

export function makeLot(n, { perRow = null, rowsPerSection = 6, seed = 1 } = {}) {
  // a row of up to 40 spaces (108 m); smaller lots get shorter rows
  const L = perRow || Math.max(10, Math.min(40, Math.round(Math.sqrt(n) * 1.2)));
  const perDouble = 2 * L;
  const doubles = Math.ceil(n / perDouble);
  const sectionsAcross = Math.max(1, Math.round(Math.sqrt(doubles / rowsPerSection)));
  const pitch = 2 * SPACE_L + AISLE; // one double row + its aisle
  const secW = L * SPACE_W, secGap = LANE;
  const spaces = [];
  const poles = [];
  let made = 0, d = 0;
  const zones = [];
  for (let k = 0; made < n; k += 1, d += 1) {
    const col = d % sectionsAcross, rowIdx = Math.floor(d / sectionsAcross);
    const x0 = LANE + col * (secW + secGap), y0 = LANE + AISLE + rowIdx * pitch;
    // two rows back to back: north row (faces the aisle above), south row
    for (const side of [0, 1]) {
      const yc = y0 + (side ? SPACE_L * 1.5 : SPACE_L / 2);
      const zoneId = `${String.fromCharCode(65 + (rowIdx % 26))}${rowIdx >= 26 ? Math.floor(rowIdx / 26) : ""}${col + 1}${side ? "s" : "n"}`;
      const z = { id: zoneId, spaces: [], x: x0 + secW / 2, y: yc };
      for (let i = 0; i < L && made < n; i += 1) {
        const id = `${zoneId}-${i + 1}`;
        const s = { id, x: x0 + SPACE_W * (i + 0.5), y: yc, angle: Math.PI / 2, zone: zoneId, row: `${rowIdx}-${col}-${side}`, idx: i, side };
        spaces.push(s); z.spaces.push(s); made += 1;
      }
      if (z.spaces.length) zones.push(z);
    }
    // light poles on the median between the two rows: every ~30 m and at both ends
    const ym = y0 + SPACE_L;
    for (let x = x0; x <= x0 + secW + 0.1; x += Math.max(27, secW / Math.max(1, Math.round(secW / 30)))) poles.push({ x, y: ym, h: 10, kind: "light" });
  }
  const W = LANE + sectionsAcross * (secW + secGap);
  const rowsDown = Math.ceil(doubles / sectionsAcross);
  const H = LANE + AISLE + rowsDown * pitch + LANE;
  // gates: one per ~600 spaces (at least 1, at most 4), spread over the edges
  const g = Math.max(1, Math.min(4, Math.round(n / 600) || 1));
  const gateSpots = [{ x: W / 2, y: 0 }, { x: 0, y: H / 2 }, { x: W, y: H / 2 }, { x: W / 2, y: H }];
  const gates = gateSpots.slice(0, g).map((p, i) => ({ id: `G${i + 1}`, ...p }));
  // destinations: buildings just outside the lot, 2-4 of them (rooftops for mounts)
  const dests = [
    { id: "Main building", x: W / 2, y: H + 25, w: Math.min(120, W * 0.6), roofH: 15 },
    { id: "East building", x: W + 25, y: H * 0.4, w: Math.min(80, H * 0.5), roofH: 12 },
    { id: "West building", x: -25, y: H * 0.6, w: Math.min(80, H * 0.5), roofH: 12 },
    { id: "North building", x: W * 0.3, y: -25, w: Math.min(80, W * 0.4), roofH: 18 },
  ].slice(0, n <= 250 ? 2 : n <= 1000 ? 3 : 4);
  const roofs = dests.flatMap((b) => {
    const horiz = Math.abs(b.y - H / 2) > Math.abs(b.x - W / 2) * (H / W);
    const pts = [];
    for (let t = -0.4; t <= 0.41; t += 0.4) pts.push(horiz ? { x: b.x + t * b.w, y: b.y + (b.y > H / 2 ? -15 : 15) } : { x: b.x + (b.x > W / 2 ? -15 : 15), y: b.y + t * b.w });
    return pts.map((p) => ({ ...p, h: b.roofH, kind: "roof" }));
  });
  return { n: spaces.length, spaces, zones, poles, roofs, gates, dests, W, H, perRow: L, sectionsAcross, seed };
}

/** Driving distance (m) from a point to a space along lanes and aisles (rectilinear, via the space's aisle). */
export function driveDist(lot, from, s) {
  const aisleY = s.side ? s.y + SPACE_L / 2 + AISLE / 2 : s.y - SPACE_L / 2 - AISLE / 2;
  return Math.abs(from.x - s.x) + Math.abs(from.y - aisleY) + Math.abs(aisleY - s.y) * 0.5 + 6;
}
export const walkDist = (s, dest) => Math.hypot(s.x - dest.x, s.y - dest.y);

/** Candidate mounting spots for cameras: existing light poles, roofs, and new-pole sites. */
export function mountSpots(lot, { newPoleHeights = [15, 20, 30] } = {}) {
  const out = [];
  for (const p of lot.poles) out.push({ ...p, kind: "light", newPole: false });
  for (const r of lot.roofs) out.push({ ...r, kind: "roof", newPole: false });
  // new poles: on the lot edge every ~40 m and on medians (same spots as light poles)
  const xs = lot.spaces.map((s) => s.x), ys = lot.spaces.map((s) => s.y);
  const x0 = Math.min(...xs) - 6, x1 = Math.max(...xs) + 6, y0 = Math.min(...ys) - 6, y1 = Math.max(...ys) + 6;
  const edge = [];
  for (let x = x0; x <= x1 + 0.1; x += 40) edge.push({ x, y: y0 }, { x, y: y1 });
  for (let y = y0 + 40; y < y1; y += 40) edge.push({ x: x0, y }, { x: x1, y });
  for (const h of newPoleHeights) {
    for (const e of edge) out.push({ ...e, h, kind: "new-edge", newPole: true });
    for (const p of lot.poles) out.push({ x: p.x, y: p.y, h, kind: "new-median", newPole: true });
  }
  return out;
}
