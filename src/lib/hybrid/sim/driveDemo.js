// One arrival, three ways: a driver with the SmartPark app, one who only reads
// the entrance sign, and one with nothing. All three come in through the same
// gate at the same moment into the same simulated lot (a frozen snapshot), and
// look for a space the way the simulator's drivers do:
//  - app: the space the engine knows is free that is closest to the door
//    (drive time + 5 x walk time, the navigator's weighting), straight there;
//    a space that turns out taken sends it to the next one;
//  - sign: drives to the area the sign shows with free spaces nearest the door,
//    then rows in order of distance to the door (as without the app);
//  - nothing: rows in order of distance to the door (the simulator's cruise),
//    taking the free space nearest the door in the first row that has one; a
//    free space is missed 8% of the time.
// Paths are in the simulator's metres (x east, y south) along the lanes.
import { AISLE, LANE, SPACE_L, SPACE_W } from "./lotGen.js";

export const DRIVE_SPEED = 4; // m/s, the simulator's driving speed in the lot
const WALK_SPEED = 1.4, WALK_WEIGHT = 5, MISS = 0.08;

function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; };
}

export function roadsOf(lot) {
  const laneXs = Array.from({ length: (lot.sectionsAcross || 1) + 1 }, (_, c) => LANE / 2 + c * (lot.perRow * SPACE_W + LANE));
  const pitch = 2 * SPACE_L + AISLE;
  const rows = Math.round((lot.H - LANE - AISLE - LANE) / pitch);
  const aisleYs = Array.from({ length: rows + 1 }, (_, k) => LANE + AISLE / 2 + k * pitch);
  return { laneXs, aisleYs };
}
export const aisleOf = (s) => (s.side ? s.y + SPACE_L / 2 + AISLE / 2 : s.y - SPACE_L / 2 - AISLE / 2);
const zoneAisle = (z) => aisleOf(z.spaces[0]);

/** A lane route from point p (on an aisle or the gate road) to point q on aisle y = q.y. */
function laneRoute(roads, p, q) {
  if (Math.abs(p.y - q.y) < 0.5) return [q];
  // up or down a drive lane: the one that makes the trip shortest
  let best = null, bd = Infinity;
  for (const x of roads.laneXs) {
    const d = Math.abs(p.x - x) + Math.abs(q.x - x);
    if (d < bd) { bd = d; best = x; }
  }
  return [{ x: best, y: p.y }, { x: best, y: q.y }, q];
}

const len = (path) => path.reduce((a, p, i) => (i ? a + Math.hypot(p.x - path[i - 1].x, p.y - path[i - 1].y) : 0), 0);

/**
 * snap: world.snapshot() (truth `occ` and the engine's `state` per space).
 * Returns { app, sign, none }: each { path, events: [{ at (m along path), text }], space, seconds, walk }.
 */
export function planArrivals(lot, snap, { signLines = null, groups = null, dest = lot.dests[0], seed = 3 } = {}) {
  const roads = roadsOf(lot);
  const gate = lot.gates[0];
  const entry = { x: gate.x, y: roads.aisleYs[0] };
  const idx = new Map(lot.spaces.map((s, i) => [s.id, i]));
  const free = (s) => !snap.spaces[idx.get(s.id)].occ;
  const walk = (s) => Math.hypot(s.x - dest.x, s.y - dest.y);
  const into = (s) => [{ x: s.x, y: aisleOf(s) }, { x: s.x, y: s.y }];
  // searchFrom: distance along the path where the driver starts looking around for a space (null: never)
  const finish = (path, events, s, searchFrom = null) => ({ path, events, space: s, seconds: Math.round(len(path) / DRIVE_SPEED), walk: Math.round(walk(s)), searchFrom });

  // --- app: straight to the best space the engine knows is free
  const app = (() => {
    const known = lot.spaces.filter((s) => /available/.test(snap.spaces[idx.get(s.id)].state));
    const cost = (s) => (Math.abs(entry.x - s.x) + Math.abs(entry.y - aisleOf(s))) / DRIVE_SPEED + (WALK_WEIGHT * walk(s)) / WALK_SPEED;
    known.sort((a, b) => cost(a) - cost(b));
    const path = [{ x: gate.x, y: gate.y }, entry];
    const events = [{ at: 0, text: `App: go to ${label(known[0])}` }];
    let at = entry;
    for (const s of known) {
      const q = { x: s.x, y: aisleOf(s) };
      path.push(...laneRoute(roads, at, q));
      at = q;
      if (free(s)) { path.push({ x: s.x, y: s.y }); events.push({ at: len(path), text: `Parked in ${label(s)}` }); return finish(path, events, s); }
      events.push({ at: len(path), text: `${label(s)} was just taken: app sends you to the next one` });
    }
    return null;
  })();

  // --- cruising (sign or nothing): rows in an order, best free space seen per row
  const r = rng(seed);
  const missed = new Set(lot.spaces.filter(() => r() < MISS).map((s) => s.id)); // the same misses for both drivers
  const cruise = (order, firstText) => {
    const path = [{ x: gate.x, y: gate.y }, entry];
    const events = [{ at: 0, text: firstText }];
    let at = entry, searchFrom = null;
    for (const z of order) {
      const y = zoneAisle(z);
      const xs = z.spaces.map((s) => s.x);
      const a = Math.min(...xs) - SPACE_W, b = Math.max(...xs) + SPACE_W;
      // enter the row's aisle at the end nearer to where we are, look along it
      const near = Math.abs(at.x - a) <= Math.abs(at.x - b) ? a : b, far = near === a ? b : a;
      if (Math.abs(at.y - y) > 0.5 || at.x < Math.min(a, b) - 1 || at.x > Math.max(a, b) + 1) path.push(...laneRoute(roads, at, { x: near, y }));
      if (searchFrom == null) searchFrom = len(path);
      const seen = z.spaces.filter((s) => free(s) && !missed.has(s.id)).sort((p, q) => walk(p) - walk(q));
      if (seen.length) {
        const s = seen[0];
        path.push(...into(s));
        events.push({ at: len(path), text: `Parked in ${label(s)}` });
        return finish(path, events, s, searchFrom);
      }
      path.push({ x: far, y });
      at = { x: far, y };
      events.push({ at: len(path), text: `${rowName(z)}: full, trying the next row` });
    }
    return null;
  };
  const byDoor = lot.zones.slice().sort((p, q) => Math.hypot(p.x - dest.x, p.y - dest.y) - Math.hypot(q.x - dest.x, q.y - dest.y));
  const none = cruise(byDoor, "No information: start with the rows nearest the door");

  let sign = null;
  if (signLines && groups) {
    const open = signLines.rows.filter((x) => !x.full && x.forYou > 0);
    const g = groups.filter((x) => open.some((o) => o.id === x.id)).sort((p, q) => Math.hypot(p.x - dest.x, p.y - dest.y) - Math.hypot(q.x - dest.x, q.y - dest.y))[0];
    if (g) {
      const line = signLines.rows.find((x) => x.id === g.id);
      const first = byDoor.filter((z) => g.zoneIds.has(z.id));
      sign = cruise([...first, ...byDoor.filter((z) => !g.zoneIds.has(z.id))], `Sign: ${g.label} ${line.forYou} free, the area nearest the door with spaces`);
    } else sign = cruise(byDoor, "Sign: lot full");
  }
  return { app, sign, none, entry };
}

const rowName = (z) => `Row ${z.id.match(/^[A-Z]+/)?.[0] || ""}`;
const label = (s) => (s ? `Row ${s.zone.match(/^[A-Z]+/)?.[0] || ""} space ${s.idx + 1}` : "?");

/** Position and heading at distance d along a path (metres). */
export function along(path, d) {
  let left = Math.max(0, d);
  for (let i = 1; i < path.length; i += 1) {
    const a = path[i - 1], b = path[i];
    const l = Math.hypot(b.x - a.x, b.y - a.y);
    if (l === 0) continue;
    if (left <= l || i === path.length - 1) {
      const k = Math.min(1, left / l);
      return { x: a.x + (b.x - a.x) * k, y: a.y + (b.y - a.y) * k, heading: Math.atan2(b.y - a.y, b.x - a.x), done: left >= l && i === path.length - 1 };
    }
    left -= l;
  }
  const p = path[path.length - 1];
  return { x: p.x, y: p.y, heading: 0, done: true };
}
export const pathLength = len;
