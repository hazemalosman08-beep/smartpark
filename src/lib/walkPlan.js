import { walkPlanner } from "./vision/walking.js";
import { projectOnSegment } from "./vision/geometry.js";

// Never turn a building label into an entrance. A mapped outline is
// sufficient for an explicitly approximate approach to the building edge.
export function walkPlan(lot, stall, goal, features) {
  const origin = stall.centroid;
  const footprints = lot.footprints || [];
  const door = lot.buildings?.find(
    (b) => b.id === (goal?.destinationId || lot.landmarkId) && !String(b.id).startsWith("osm-guide-"),
  );
  const outline = footprints.find((f) => f.id && f.id === lot.landmarkId)?.points;
  const edge = outline
    ?.map((a, i) => projectOnSegment(origin, a, outline[(i + 1) % outline.length]))
    .sort((a, b) => a.distance - b.distance)[0]?.point;
  const to = door || edge;
  if (!to || !(lot.metersPerUnit > 0)) return null;
  const route = walkPlanner(lot, features, to)?.routeFrom(origin);
  if (!route?.path?.length || !Number.isFinite(route.length)) return null;
  const pts = route.path;
  const pad = 12 / lot.metersPerUnit;
  const xs = pts.map((p) => p.x),
    ys = pts.map((p) => p.y);
  const l = Math.min(...xs) - pad,
    t = Math.min(...ys) - pad;
  const w = Math.max(...xs) + pad - l,
    h = Math.max(...ys) + pad - t;
  const pack = (poly) => poly.map(({ x, y }) => [+x.toFixed(3), +y.toFixed(3)]);
  const near = (p) => p.x >= l && p.x <= l + w && p.y >= t && p.y <= t + h;
  return {
    label: stall.label,
    name: goal?.name || door?.name || "Building",
    edge: !door,
    meters: Math.max(1, Math.round(route.length * lot.metersPerUnit)),
    bounds: [l, t, w, h],
    path: pack(pts),
    footprints: footprints.filter((f) => f.points === outline || f.points.some(near)).map((f) => pack(f.points)),
    stalls: lot.stalls.filter((s) => near(s.centroid)).map((s) => pack(s.poly)),
  };
}
