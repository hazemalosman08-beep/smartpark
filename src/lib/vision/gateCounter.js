// Counting cars in and out at a lot's entrance, from one camera.
//
// Staff draw a line across the entrance in the camera picture (a -> b, in % of
// the picture) and tap the lot's side of it. Each tracked car's ground point
// (the bottom middle of its box) is followed from frame to frame: crossing to
// the lot's side counts IN, crossing back counts OUT.
//
// Kept honest on purpose:
//  * A car must be clearly on one side (more than DEADBAND % of the picture
//    from the line) before and after, so a car standing on the line does not
//    count again and again.
//  * Only crossings within the drawn line count (with a little slack at its
//    ends), not a car driving past the end of it.
//  * A car counts once per direction until it crosses back.
// It knows nothing of the cars already inside when it starts: staff give that
// number (or it starts from what the camera sees in the spaces).

const DEADBAND = 1.2; // % of the picture
const END_SLACK = 0.15; // share of the line's length beyond each end
const FORGET_MS = 60_000;

/** Which side of the line a point is on: +1, -1, or 0 (too close to tell). */
export function sideOf(line, p) {
  const { a, b } = line;
  const dx = b.x - a.x, dy = b.y - a.y, len = Math.hypot(dx, dy) || 1;
  const d = ((p.x - a.x) * dy - (p.y - a.y) * dx) / len; // signed distance, % of the picture
  if (Math.abs(d) < DEADBAND) return 0;
  return d > 0 ? 1 : -1;
}

/** Where along the line a point projects: 0 at a, 1 at b. */
function along(line, p) {
  const { a, b } = line;
  const dx = b.x - a.x, dy = b.y - a.y;
  return ((p.x - a.x) * dx + (p.y - a.y) * dy) / (dx * dx + dy * dy || 1);
}

/** The line staff drew: a, b and a point on the lot's side. Null when unusable. */
export function makeGateLine(a, b, lotSidePoint) {
  if (!a || !b || Math.hypot(b.x - a.x, b.y - a.y) < 3) return null;
  const line = { a, b };
  const s = sideOf(line, lotSidePoint || { x: 50, y: 50 });
  if (!s) return null;
  return { a, b, inSide: s };
}

/**
 * The counter. update(tracks, now) with the tracker's cars (x, y, w, h in %
 * of the picture, a stable key); returns { in, out, events: [{ key, dir }] }.
 */
export function createGateCounter(line) {
  const last = new Map(); // key -> { side, t, p }
  let ins = 0, outs = 0;
  return {
    get in() { return ins; },
    get out() { return outs; },
    reset() { last.clear(); ins = 0; outs = 0; },
    forgetTracks() { last.clear(); },
    update(tracks, now = Date.now()) {
      const events = [];
      if (!line) return { in: ins, out: outs, events };
      for (const t of tracks || []) {
        if (t.state === "lost") continue;
        const p = { x: t.x + t.w / 2, y: t.y + t.h };
        const side = sideOf(line, p);
        const prev = last.get(t.key);
        if (!side) { if (prev) prev.t = now; continue; }
        if (prev && prev.side !== side) {
          // Where it crossed: the middle of its last clear point and this one.
          const mid = { x: (prev.p.x + p.x) / 2, y: (prev.p.y + p.y) / 2 };
          const u = along(line, mid);
          if (u >= -END_SLACK && u <= 1 + END_SLACK) {
            const dir = side === line.inSide ? "in" : "out";
            if (dir === "in") ins += 1; else outs += 1;
            events.push({ key: t.key, dir });
          }
        }
        last.set(t.key, { side, t: now, p });
      }
      for (const [k, v] of last) if (now - v.t > FORGET_MS) last.delete(k);
      return { in: ins, out: outs, events };
    },
  };
}

/** Cars inside now from a starting count and the crossings, never below 0 or above the spaces. */
export function insideNow(start, ins, outs, spaces = Infinity) {
  return Math.max(0, Math.min(spaces, (start || 0) + ins - outs));
}
