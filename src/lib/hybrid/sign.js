// Entrance sign: free spaces per area, readable in about a second while driving.
//
// Rules (so drivers don't stop to read it):
//  - at most 4 lines, one number and one arrow each, FULL instead of 0;
//  - only spaces the system trusts (verified or likely free), never "maybe";
//  - "free for you": cars that came in and haven't parked yet are taken off
//    first, so the car behind doesn't chase the same spaces;
//  - numbers change at most every `holdSec` so the board doesn't flicker.

const ARROWS = ["↑", "↗", "→", "↘", "↓", "↙", "←", "↖"];

/** Arrow for a direction given as an angle (radians) from "straight ahead". */
export function arrowFor(angle) {
  const k = Math.round(((angle % (2 * Math.PI)) + 2 * Math.PI) / (Math.PI / 4)) % 8;
  return ARROWS[k];
}

/**
 * Group the engine's small zones into at most `maxGroups` sign areas around one
 * entrance: split left/right of the entrance, then near/far.
 * zones: [{ id, x, y }], gate: { x, y }, into: unit vector pointing into the lot.
 * Returns [{ id, label, zoneIds: Set, x, y, arrow }], nearest first.
 */
export function signGroups(zones, gate, into, { maxGroups = 4 } = {}) {
  const side = (z) => (z.x - gate.x) * -into.y + (z.y - gate.y) * into.x; // >0: right of the driver
  const depth = (z) => (z.x - gate.x) * into.x + (z.y - gate.y) * into.y;
  // zones well to one side go left/right; a lot straight ahead is split by depth only
  const wide = 0.15 * Math.max(1, ...zones.map((z) => Math.abs(depth(z))));
  const halves = maxGroups >= 2 ? [zones.filter((z) => side(z) < -wide), zones.filter((z) => side(z) > wide), zones.filter((z) => Math.abs(side(z)) <= wide)] : [zones];
  const sideName = maxGroups >= 2 ? ["left", "right", null] : [null];
  const used = halves.map((list, i) => Object.assign(list, { sideName: sideName[i] })).filter((x) => x.length);
  const per = Math.max(1, Math.floor(maxGroups / used.length));
  const parts = [];
  for (const h of used) {
    // split into `per` bands by depth, never splitting one row (its zones share a row letter)
    const keyOf = (z) => rowOf(z.id) ?? String(Math.round(depth(z)));
    const byKey = new Map();
    for (const z of h) { const k = keyOf(z); if (!byKey.has(k)) byKey.set(k, []); byKey.get(k).push(z); }
    const keys = [...byKey.entries()].map(([k, list]) => ({ k, list, d: list.reduce((a, z) => a + depth(z), 0) / list.length })).sort((a, b) => a.d - b.d);
    const bands = Math.min(per, keys.length);
    for (let b = 0; b < bands; b += 1) parts.push(Object.assign(keys.slice(Math.floor((b * keys.length) / bands), Math.floor(((b + 1) * keys.length) / bands)).flatMap((x) => x.list), { sideName: used.length > 1 ? h.sideName : null }));
  }
  const groups = parts.map((list) => {
    const x = list.reduce((a, z) => a + z.x, 0) / list.length, y = list.reduce((a, z) => a + z.y, 0) / list.length;
    const ang = Math.atan2(side({ x, y }), depth({ x, y }));
    const rows = [...new Set(list.map((z) => rowOf(z.id)).filter(Boolean))].sort();
    return { zoneIds: new Set(list.map((z) => z.id)), x, y, arrow: arrowFor(ang), depth: depth({ x, y }), rows, sideName: list.sideName };
  });
  groups.sort((a, b) => a.depth - b.depth || a.x - b.x);
  return groups.map((g, i) => {
    const id = String.fromCharCode(65 + i);
    const rowsLabel = g.rows.length ? (g.rows.length === 1 ? `Row ${g.rows[0]}` : `Rows ${g.rows[0]}–${g.rows[g.rows.length - 1]}`) : null;
    const base = rowsLabel || `Area ${id}`;
    return { id, label: g.sideName ? `${base} ${g.sideName}` : base, ...g };
  });
}

// "C2n" -> "C" (the row letters the lot's painted signs use); anything else -> null
const rowOf = (id) => (typeof id === "string" && /^[A-Z]+/.test(id) ? id.match(/^[A-Z]+/)[0] : null);

/**
 * Sign lines now. summary: engine.zoneSummary(now); inside: cars counted in by
 * the gates (engine.inside) or null. Cars inside but not yet parked are spread
 * over the areas in proportion to their free spaces and taken off.
 */
export function signLines(summary, groups, { inside = null, fullBelow = 1 } = {}) {
  const byZone = new Map(summary.map((z) => [z.zone, z]));
  const rows = groups.map((g) => {
    let free = 0, occupied = 0, spaces = 0;
    for (const id of g.zoneIds) {
      const z = byZone.get(id);
      if (!z) continue;
      free += z.verifiedFree + z.likelyFree;
      occupied += z.spaces - z.expectedFree;
      spaces += z.spaces;
    }
    return { id: g.id, label: g.label, arrow: g.arrow, free, occupied, spaces };
  });
  const totalFree = rows.reduce((a, r) => a + r.free, 0);
  const parked = rows.reduce((a, r) => a + r.occupied, 0);
  const driving = inside == null ? 0 : Math.max(0, inside - parked);
  for (const r of rows) {
    const share = totalFree ? (driving * r.free) / totalFree : 0;
    r.forYou = Math.max(0, Math.floor(r.free - share));
    r.full = r.forYou < fullBelow;
  }
  const total = rows.reduce((a, r) => a + r.forYou, 0);
  return { rows, total, full: total < fullBelow, driving: Math.round(driving) };
}

/** Keeps the shown numbers steady: a line changes at most every holdSec (FULL shows at once). */
export function createSignHold(holdSec = 5) {
  const last = new Map();
  return (lines, now) => {
    const rows = lines.rows.map((r) => {
      const prev = last.get(r.id);
      if (!prev || r.full !== prev.full || now - prev.at >= holdSec) { last.set(r.id, { ...r, at: now }); return r; }
      return { ...r, forYou: prev.forYou, full: prev.full };
    });
    const total = rows.reduce((a, r) => a + r.forYou, 0);
    return { ...lines, rows, total, full: rows.every((r) => r.full) };
  };
}
