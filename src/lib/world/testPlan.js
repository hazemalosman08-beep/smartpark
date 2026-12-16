// TEST MODE ONLY: a lot plan for the in-lot guide, made from a World lot's
// space outlines, so the guide can be tried on a lot that has no camera.
// Every space is shown free (a pretend reading, labelled TEST in the app).
//
// World gives space outlines but no driving aisles, so they are worked out:
// spaces are turned so their long side is upright, grouped into rows, and a
// gap of 3 m or more between two rows is an aisle. A lane along each end of
// the rows joins the aisles; the entrance is the lane end nearest the driver.
// It is an approximation for testing, not a surveyed plan.
import { readingFromSpaces } from "../campusFeeds.js";
import { buildLaneGraph, deriveLot, pathLength, routeToStall, rowLetter } from "../vision/lot.js";
import { buildManeuvers } from "../vision/navigation.js";

const M_LAT = 110540;
const mLon = (lat) => 111320 * Math.cos((lat * Math.PI) / 180);

function ringOf(space) {
  const g = space?.geometry;
  const r = g?.type === "Polygon" ? g.coordinates?.[0] : g?.type === "MultiPolygon" ? g.coordinates?.[0]?.[0] : null;
  if (!Array.isArray(r) || r.length < 4) return null;
  const pts = r.slice(0, -1);
  return pts.length >= 3 && pts.every((p) => Number.isFinite(p?.[0]) && Number.isFinite(p?.[1])) ? pts : null;
}

/**
 * The lot plan (calibration) for a World lot, or null if it has too few spaces.
 * from: [lon, lat] of the driver (picks the entrance), optional.
 */
export function planFromWorldLot(lot, from = null) {
  const rings = (lot?.spaces || []).map((s) => ({ id: s?.properties?.id || "", pts: ringOf(s) })).filter((s) => s.pts);
  if (rings.length < 3) return null;
  const all = rings.flatMap((s) => s.pts);
  const lon0 = all.reduce((a, p) => a + p[0], 0) / all.length, lat0 = all.reduce((a, p) => a + p[1], 0) / all.length;
  const toM = ([lon, lat]) => ({ x: (lon - lon0) * mLon(lat0), y: -(lat - lat0) * M_LAT }); // y down, like a picture

  // The spaces' long side, averaged (angles doubled, so opposite directions agree).
  let sx = 0, sy = 0;
  const spaces = rings.map((s) => {
    const q = s.pts.map(toM);
    let best = null;
    for (let i = 0; i < q.length; i += 1) {
      const a = q[i], b = q[(i + 1) % q.length];
      const len = Math.hypot(b.x - a.x, b.y - a.y);
      if (!best || len > best.len) best = { len, ang: Math.atan2(b.y - a.y, b.x - a.x) };
    }
    sx += Math.cos(2 * best.ang); sy += Math.sin(2 * best.ang);
    return { id: s.id, q };
  });
  const long = Math.atan2(sy, sx) / 2;
  // Turn everything so the long side points down (rows run left to right).
  const turn = Math.PI / 2 - long;
  const c = Math.cos(turn), s = Math.sin(turn);
  const rot = (p) => ({ x: p.x * c - p.y * s, y: p.x * s + p.y * c });
  for (const sp of spaces) {
    sp.r = sp.q.map(rot);
    sp.cx = sp.r.reduce((a, p) => a + p.x, 0) / sp.r.length;
    sp.cy = sp.r.reduce((a, p) => a + p.y, 0) / sp.r.length;
  }
  const depths = spaces.map((sp) => Math.max(...sp.r.map((p) => p.y)) - Math.min(...sp.r.map((p) => p.y))).sort((a, b) => a - b);
  const depth = Math.min(7, Math.max(3.5, depths[Math.floor(depths.length / 2)] || 5));

  // Rows: spaces whose middles are at about the same height.
  const sorted = [...spaces].sort((a, b) => a.cy - b.cy);
  const rows = [];
  for (const sp of sorted) {
    const last = rows[rows.length - 1];
    if (last && Math.abs(sp.cy - last.y) < depth * 0.4) { last.items.push(sp); last.y = last.items.reduce((a, x) => a + x.cy, 0) / last.items.length; } else rows.push({ y: sp.cy, items: [sp] });
  }
  const minX = Math.min(...spaces.map((sp) => sp.cx)) - 4, maxX = Math.max(...spaces.map((sp) => sp.cx)) + 4;

  // Aisles: a gap of 3 m or more between neighbouring rows.
  const aisles = [];
  for (let i = 0; i + 1 < rows.length; i += 1) {
    const gap = (rows[i + 1].y - depth / 2) - (rows[i].y + depth / 2);
    if (gap >= 3) aisles.push((rows[i].y + depth / 2 + rows[i + 1].y - depth / 2) / 2);
  }
  if (!aisles.length) aisles.push(rows[rows.length - 1].y + depth / 2 + 3.5); // one row: drive along its front
  // Each row faces its nearest aisle.
  const lanes = aisles.map((y, i) => ({ id: `lane-${i + 1}`, points: [{ x: minX, y }, { x: maxX, y }] }));
  const top = Math.min(...aisles), bottom = Math.max(...aisles);
  if (aisles.length > 1) {
    lanes.push({ id: "lane-left", points: [{ x: minX, y: top }, { x: minX, y: bottom }] });
    lanes.push({ id: "lane-right", points: [{ x: maxX, y: top }, { x: maxX, y: bottom }] });
  }

  // Stalls: front edge (the aisle side) first, as the guide expects.
  const stallsM = [];
  rows.forEach((row, ri) => {
    const letter = rowLetter(ri);
    const aisle = aisles.reduce((a, y) => (Math.abs(y - row.y) < Math.abs(a - row.y) ? y : a), aisles[0]);
    const faceDown = aisle > row.y;
    row.items.sort((a, b) => a.cx - b.cx).forEach((sp, k) => {
      const pts = [...sp.r].sort((a, b) => (faceDown ? b.y - a.y : a.y - b.y)); // front two first
      const front = pts.slice(0, 2).sort((a, b) => a.x - b.x), back = pts.slice(2, 4).sort((a, b) => b.x - a.x);
      stallsM.push({ id: `${letter}${k + 1}-${(sp.id || `${ri}-${k}`).replace(/[^A-Za-z0-9]/g, "").slice(-8)}`, row: letter, index: k + 1, label: `${letter}${k + 1}`, ptsM: [...front, ...back] });
    });
  });

  // Entrance: the lane end nearest the driver (else the lower-left one).
  const ends = lanes.flatMap((l) => [l.points[0], l.points[l.points.length - 1]]);
  const me = from ? rot(toM(from)) : null;
  const entranceM = me ? ends.reduce((a, p) => (Math.hypot(p.x - me.x, p.y - me.y) < Math.hypot(a.x - me.x, a.y - me.y) ? p : a)) : ends.reduce((a, p) => (p.y - p.x > a.y - a.x ? p : a));

  // To the plan's own units: % of a frame around everything, with its size in metres.
  const pad = 6;
  const xs = [...stallsM.flatMap((st) => st.ptsM.map((p) => p.x)), minX, maxX], ys = [...stallsM.flatMap((st) => st.ptsM.map((p) => p.y)), top, bottom];
  const x0 = Math.min(...xs) - pad, y0 = Math.min(...ys) - pad;
  const W = Math.max(...xs) + pad - x0, H = Math.max(...ys) + pad - y0;
  const pc = (p) => ({ x: Math.round(((p.x - x0) / W) * 10000) / 100, y: Math.round(((p.y - y0) / H) * 10000) / 100 });
  return {
    view: "overhead",
    aspect: W / H,
    ground: { quad: [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }, { x: 0, y: 100 }], width: W, length: H },
    stalls: stallsM.map(({ ptsM, ...st }) => ({ ...st, poly: ptsM.map(pc) })),
    lanes: lanes.map((l) => ({ ...l, points: l.points.map(pc) })),
    entrance: pc(entranceM),
    test: true,
    // How to put a GPS point on this plan (phoneOnPlan).
    geo: { lon0, lat0, turn, x0, y0, W, H },
  };
}

/**
 * The phone's GPS position on a test plan, in the lot's units (metres from the
 * plan's corner), or null when it is more than `margin` metres outside the lot.
 */
export function phoneOnPlan(calibration, at, margin = 25) {
  const g = calibration?.geo;
  if (!g || !Array.isArray(at) || !Number.isFinite(at[0]) || !Number.isFinite(at[1])) return null;
  const m = { x: (at[0] - g.lon0) * mLon(g.lat0), y: -(at[1] - g.lat0) * M_LAT };
  const c = Math.cos(g.turn), s = Math.sin(g.turn);
  const x = m.x * c - m.y * s - g.x0, y = m.x * s + m.y * c - g.y0;
  if (x < -margin || y < -margin || x > g.W + margin || y > g.H + margin) return null;
  return { x: Math.min(g.W, Math.max(0, x)), y: Math.min(g.H, Math.max(0, y)) };
}

/** A pretend camera feed for a World lot: every space free, marked TEST. */
export function testFeedFor(lot, from = null, now = Date.now(), pick = Math.random) {
  const calibration = planFromWorldLot(lot, from);
  if (!calibration) return null;
  const reading = readingFromSpaces(calibration.stalls.map((st) => [st.id, "f"]), now);
  return { id: `test-${lot.id}`, test: true, lotId: String(lot.id), lotName: lot.name || "Parking lot", calibration, camera: null, cameraLot: true, reading, targetId: testTarget(calibration, pick) };
}

/** A space to drive to in test mode: every space is "free", so the nearest
 * one is at the entrance (0 m). Instead one well into the lot (between 40% and
 * 80% of the longest drive) so the guide has real turns to show. */
export function testTarget(calibration, pick = Math.random) {
  const lot = deriveLot(calibration), graph = buildLaneGraph(lot.lanes);
  const step = Math.max(1, Math.floor(lot.stalls.length / 250));
  const runs = [];
  for (let i = 0; i < lot.stalls.length; i += step) {
    const st = lot.stalls[i], r = routeToStall(lot, graph, st);
    if (r.length > 2) runs.push([st.id, pathLength(r)]);
  }
  if (!runs.length) return null;
  const far = Math.max(...runs.map((x) => x[1]));
  const mid = runs.filter((x) => x[1] >= far * 0.4 && x[1] <= far * 0.8);
  const from = mid.length ? mid : runs;
  return from[Math.min(from.length - 1, Math.floor(pick() * from.length))][0];
}

/** A point on a test plan (lot units, metres) back on the map: [lon, lat]. */
export function planToGeo(calibration, p) {
  const g = calibration?.geo;
  if (!g || !p) return null;
  const xr = p.x + g.x0, yr = p.y + g.y0, c = Math.cos(g.turn), s = Math.sin(g.turn);
  const mx = xr * c + yr * s, my = -xr * s + yr * c;
  return [g.lon0 + mx / mLon(g.lat0), g.lat0 - my / M_LAT];
}

const derived = new WeakMap();
/**
 * Directions to a space for World's map: the route as a line on the map, the
 * space's outline, the next turn and how far. at: [lon, lat] of the phone (in
 * or next to the lot), else the route starts at the plan's entrance.
 */
export function testRoute(calibration, targetId, at = null) {
  if (!calibration) return null;
  let d = derived.get(calibration);
  if (!d) { const lot = deriveLot(calibration); d = { lot, graph: buildLaneGraph(lot.lanes) }; derived.set(calibration, d); }
  const { lot, graph } = d;
  const st = lot.stalls.find((x) => x.id === targetId) || lot.stalls[0];
  if (!st) return null;
  const me = phoneOnPlan(calibration, at);
  const route = routeToStall(lot, graph, st, me || lot.entrance);
  if (!route || route.length < 2) return null;
  const meters = pathLength(route) * lot.metersPerUnit;
  const steps = buildManeuvers(route, st, lot.metersPerUnit);
  const next = steps.find((m) => m.at > 4) || steps[steps.length - 1] || null;
  const geo = (p) => planToGeo(calibration, p);
  return {
    label: st.label, meters, fromPhone: Boolean(me),
    line: route.map(geo),
    space: [...st.poly, st.poly[0]].map(geo),
    start: geo(route[0]),
    next: next && { kind: next.kind, text: next.text, in: Math.max(0, Math.round(next.at)) },
    arrived: meters < 6,
  };
}
