// "Did you park here?": from the phone's GPS fix, the space the driver most
// likely parked in, plus the next closest ones to offer if that guess is wrong.
//
// Phone GPS is often off by 3-5 m (more next to tall buildings) and a space is
// about 2.7 m wide, so the fix alone can't name the space: the driver confirms
// it with one tap, or picks another.
//
// Spaces come from the campus map's live lots:
// [{ lotId, feedId, spaces: [{ id, label, poly: [{x, y}], status }] }], in local metres.

/** Centre of a polygon (mean of its corners). */
export function polyCentre(poly) {
  let x = 0, y = 0;
  for (const p of poly) { x += p.x; y += p.y; }
  return { x: x / poly.length, y: y / poly.length };
}

/** Is p inside the polygon (even-odd rule)? */
export function inPoly(p, poly) {
  let inside = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) inside = !inside;
  }
  return inside;
}

/** Distance from p to the polygon (0 inside it). */
export function distToPoly(p, poly) {
  if (inPoly(p, poly)) return 0;
  let best = Infinity;
  for (let i = 0; i < poly.length; i += 1) {
    const a = poly[i], b = poly[(i + 1) % poly.length];
    const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy;
    const t = L ? Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L)) : 0;
    best = Math.min(best, Math.hypot(p.x - (a.x + t * dx), p.y - (a.y + t * dy)));
  }
  return best;
}

/**
 * The spaces near a GPS fix, most likely first: [{ lot, space, d }].
 * at: { x, y } local metres; accuracy: the fix's reported accuracy (m), used
 * to decide how far to look. Spaces another car is seen in are put after free
 * and unknown ones (the driver can't have parked on top of a car), but kept,
 * because the camera may be the one that's wrong.
 * Returns [] when no space is within reach (not in a mapped lot).
 */
export function parkingCandidates(at, lots, { accuracy = 5, max = 6 } = {}) {
  const reach = Math.max(12, Math.min(40, accuracy * 3));
  const out = [];
  for (const lot of lots || []) {
    for (const space of lot.spaces || []) {
      if (!space.poly?.length) continue;
      const d = distToPoly(at, space.poly);
      if (d <= reach) out.push({ lot, space, d });
    }
  }
  // A space a camera sees taken counts as about one space farther away.
  const score = (c) => c.d + (c.space.status === "occupied" ? 2.7 : 0);
  out.sort((a, b) => score(a) - score(b));
  return out.slice(0, max);
}

/** The space under a point the driver tapped on the map, or null. */
export function spaceAt(at, lots) {
  for (const lot of lots || []) for (const space of lot.spaces || []) if (space.poly?.length && inPoly(at, space.poly)) return { lot, space, d: 0 };
  return null;
}
