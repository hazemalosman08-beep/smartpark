// Display only. Never create a walking route, door, obstacle or parking target from a label.
import { pointToPolygon } from "../feedPlacement.js";
import { lotProjection } from "./mapMatching.js";
const valid = (ll) =>
  Array.isArray(ll) &&
  Number.isFinite(ll[0]) &&
  Number.isFinite(ll[1]) &&
  Math.abs(ll[0]) <= 180 &&
  Math.abs(ll[1]) <= 85;
const title = (b) =>
  typeof b?.name === "string" && b.name !== "Nearest building" && b.name !== "This building" ? b.name.trim() : "";
const dist = (p, q) => Math.hypot(p.x - q.x, p.y - q.y);

export function withGuideLandmarks(lot, feed, goal, candidates = [], reach = 60) {
  const project = lotProjection(feed);
  if (!project || !lot.stalls.length || (!goal && !candidates?.length)) return lot;
  const scale = lot.metersPerUnit || 1;
  const samples = lot.stalls.map((s) => s.centroid).concat(lot.entrances || []);
  const xs = samples.map((p) => p.x),
    ys = samples.map((p) => p.y);
  const limit = reach / scale;
  const box = [Math.min(...xs) - limit, Math.min(...ys) - limit, Math.max(...xs) + limit, Math.max(...ys) + limit];
  const list = [],
    pins = [];
  for (const b of [goal, ...(candidates || [])]) {
    if (!valid(b?.centre)) continue;
    const center = project(b.centre);
    if (!Number.isFinite(center.x + center.y)) continue;
    const selected = b === goal;
    const ring = b.shape?.ring;
    if (!Array.isArray(ring) || ring.length < 4 || ring.length > 3000 || !ring.every(valid)) {
      if (title(b) && samples.some((p) => dist(p, center) <= limit))
        pins.push({ ...center, name: title(b), selected });
      continue;
    }
    const points = ring.map(project);
    if (dist(points[0], points.at(-1)) < 1e-6) points.pop();
    if (points.some((p) => !Number.isFinite(p.x + p.y))) continue;
    if (
      points.every((p) => p.x < box[0]) ||
      points.every((p) => p.x > box[2]) ||
      points.every((p) => p.y < box[1]) ||
      points.every((p) => p.y > box[3])
    )
      continue;
    // Test to the actual wall. A large building may have a distant centre.
    let d = Infinity;
    for (const p of samples) {
      const hit = pointToPolygon(p, points);
      if (hit.d < d) d = hit.d;
      if (d === 0) break;
    }
    if (d > limit) continue;
    const holes = (b.shape.holes || [])
      .filter((r) => Array.isArray(r) && r.length >= 4 && r.every(valid))
      .map((r) => r.map(project));
    list.push({ center, points, holes, name: title(b), selected, d, height: Number(b.shape.height) });
  }
  list.sort((a, b) => Number(b.selected) - Number(a.selected) || Number(!!b.name) - Number(!!a.name) || a.d - b.d);
  const footprints = [],
    labels = [];
  let selectedId = null;
  for (const b of list) {
    if (footprints.length >= 12) break;
    const duplicate = footprints.find(
      (f) =>
        dist(f.center, b.center) * scale < 1 ||
        (pointToPolygon(b.center, f.points).d === 0 && pointToPolygon(f.center, b.points).d === 0),
    );
    if (duplicate) {
      if (!duplicate.name) duplicate.name = b.name;
      continue;
    }
    const id = "osm-guide-" + footprints.length;
    const pin = pins.find(
      (p) => pointToPolygon(p, b.points).d === 0 && !b.holes.some((h) => pointToPolygon(p, h).d === 0),
    );
    const name = (pin?.selected && pin.name) || b.name || pin?.name || "";
    if (b.selected || pin?.selected) selectedId = id;
    const height = Number.isFinite(b.height) && b.height > 0 ? Math.min(80, b.height) : undefined;
    footprints.push({ ...b, name, id, height });
  }
  // Use a searched pin without an outline as a label only. No made-up walls.
  if (!selectedId && pins[0]?.selected) {
    selectedId = "osm-guide-pin";
    labels.push({ ...pins[0], id: selectedId });
  }
  for (const f of footprints) {
    if (!f.name) continue;
    const same = lot.buildings?.find(
      (b) => b.name?.toLowerCase() === f.name.toLowerCase() && pointToPolygon(b, f.points).d * scale < 8,
    );
    if (same) {
      if (f.id === selectedId) selectedId = same.id;
      continue;
    }
    labels.push({ ...f.center, id: f.id, name: f.name, height: f.height });
  }
  if (!footprints.length && !labels.length) return lot;
  // Leave manually mapped geometry intact. Avoid duplicate blocks in the same place.
  const extras = footprints
    .filter((f) => !lot.footprints?.some((p) => pointToPolygon(f.center, p.points).d === 0))
    .map(({ id, points, holes, height }) => ({ id, points, holes, height }));
  return {
    ...lot,
    landmarkId: selectedId,
    landmarks: labels,
    buildings: [...(lot.buildings || []), ...labels],
    footprints: [...(lot.footprints || []), ...extras],
  };
}
