// SmartPark World: parking lot outlines as reviewable records.
//
// - Every outline is a GeoJSON polygon in WGS84, [longitude, latitude] order.
// - A record is a "draft" until staff approve it; only approval gives it a
//   permanent id. Approved records are never overwritten by an import, a
//   preview or a restore.
// - Records are keyed by source + source id, so the same lot from the same
//   source is never added twice.
// - Geometry kind ("mapped", "detected", "inferred", "manual") and geometry
//   confidence are kept apart from occupancy, which always starts "unknown".
// - Capacity and accessible spaces are only what the source says (null when
//   it says nothing). Nothing is guessed.

import { toLatLon } from "../osm.js";

export const STORE_KEY = "smartpark-world-lots-v1";
export const GEOMETRY_KINDS = ["mapped", "detected", "inferred", "manual"];

export const emptyStore = () => ({ version: 1, records: {} });
export const recordKey = (source, sourceId) => `${source}:${sourceId}`;

const round = (v) => Math.round(v * 1e7) / 1e7;
const closeRing = (ring) => {
  if (!ring.length) return ring;
  const [a, b] = [ring[0], ring[ring.length - 1]];
  return a[0] === b[0] && a[1] === b[1] ? ring : [...ring, a];
};
const isLonLat = ([lon, lat]) => Number.isFinite(lon) && Number.isFinite(lat) && Math.abs(lon) <= 180 && Math.abs(lat) <= 90;

/** Stable short hash (FNV-1a) for permanent ids and keyless imports. */
export function hash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) { h ^= text.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36).padStart(7, "0");
}

/**
 * Drafts from the OpenStreetMap lots of a loaded place (osm from fetchArea /
 * parseOsm). Outlines only, on the site itself: single parking points, single
 * spaces and lots outside the site's outline are left out (see parkingPoints).
 */
export function draftsFromOsm(osm, { now = new Date().toISOString() } = {}) {
  if (!osm?.bounds) return [];
  return (osm.parking || []).filter((p) => !p.point && !p.space && p.inComplex !== false && p.outer?.length >= 3).map((p) => ({
    key: recordKey("osm", p.id),
    source: "osm",
    sourceId: p.id,
    id: null,
    status: "draft",
    name: p.name || "",
    kind: p.kind || "surface",
    geometryKind: "mapped",
    geometryConfidence: null, // not measured: an OSM outline is as good as its mapper
    occupancy: "unknown",
    capacity: Number.isFinite(p.capacity) ? p.capacity : null,
    accessible: Number.isFinite(p.accessible) ? p.accessible : null,
    ring: closeRing(p.outer.map((q) => { const g = toLatLon(osm.bounds, q.x, q.y); return [round(g.lon), round(g.lat)]; })),
    attribution: "© OpenStreetMap contributors (ODbL)",
    place: osm.name || "",
    importedAt: now,
  }));
}

/** Parking mapped only as a point (no outline): kept apart from lot outlines. */
export function parkingPoints(osm) {
  if (!osm?.bounds) return [];
  return (osm.parking || []).filter((p) => p.point).map((p) => {
    const c = p.outer.reduce((a, q) => ({ x: a.x + q.x / p.outer.length, y: a.y + q.y / p.outer.length }), { x: 0, y: 0 });
    const g = toLatLon(osm.bounds, c.x, c.y);
    return { source: "osm", sourceId: p.id, name: p.name || "", lon: round(g.lon), lat: round(g.lat), capacity: Number.isFinite(p.capacity) ? p.capacity : null };
  });
}

/**
 * Add drafts to the store. Same source + id: an approved record is kept as
 * it is; a draft is refreshed. Returns { store, added, updated, keptApproved }.
 */
export function mergeDrafts(store, drafts) {
  const records = { ...store.records };
  let added = 0, updated = 0, keptApproved = 0;
  for (const d of drafts) {
    const old = records[d.key];
    if (old?.status === "approved") { keptApproved++; continue; }
    records[d.key] = { ...d, status: "draft", id: null, occupancy: "unknown" };
    if (old) updated++; else added++;
  }
  return { store: { ...store, records }, added, updated, keptApproved };
}

/** Explicit review: the only way a record gets a permanent id. */
export function approve(store, key, { now = new Date().toISOString() } = {}) {
  const r = store.records[key];
  if (!r || r.status === "approved") return store;
  return { ...store, records: { ...store.records, [key]: { ...r, status: "approved", id: `lot-${hash(key)}`, approvedAt: now } } };
}

/** Remove a draft (approved records are not removed here). */
export function discard(store, key) {
  if (store.records[key]?.status !== "draft") return store;
  const records = { ...store.records };
  delete records[key];
  return { ...store, records };
}

/** Records to show: inferred geometry only when asked for. */
export function visibleRecords(store, { includeInferred = false, place = null } = {}) {
  return Object.values(store.records)
    .filter((r) => includeInferred || r.geometryKind !== "inferred")
    .filter((r) => !place || r.place === place)
    .sort((a, b) => (a.status === "approved" ? 0 : 1) - (b.status === "approved" ? 0 : 1) || (a.name || "~").localeCompare(b.name || "~", undefined, { numeric: true }));
}

/** GeoJSON FeatureCollection, WGS84 [lon, lat]. */
export function toGeoJson(store, opts = {}) {
  return {
    type: "FeatureCollection",
    features: visibleRecords(store, opts).map((r) => ({
      type: "Feature",
      id: r.id || r.key,
      geometry: { type: "Polygon", coordinates: [r.ring] },
      properties: {
        id: r.id, source: r.source, sourceId: r.sourceId, status: r.status, name: r.name, kind: r.kind,
        geometryKind: r.geometryKind, geometryConfidence: r.geometryConfidence, occupancy: "unknown",
        capacity: r.capacity, accessible: r.accessible, attribution: r.attribution,
      },
    })),
  };
}

/**
 * Read a GeoJSON file into drafts, checking it first. Pixel JSON (detector
 * output in image pixels), other coordinate systems and anything that is not
 * lon/lat polygons is rejected with a reason. Imported records are always
 * drafts with unknown occupancy, whatever the file says.
 * Returns { drafts, rejected: [reason...] }.
 */
export function draftsFromGeoJson(json, { fileName = "import", now = new Date().toISOString() } = {}) {
  const rejected = [];
  if (!json || typeof json !== "object") return { drafts: [], rejected: ["Not JSON"] };
  if (json.type !== "FeatureCollection" || !Array.isArray(json.features)) {
    const pixel = Array.isArray(json.spaces) || json.sourceWidthPx || json.coordinateSystem === "pixel";
    return { drafts: [], rejected: [pixel ? "This is pixel output (positions in the photo), not map coordinates. Place it on the map first." : "Not a GeoJSON FeatureCollection"] };
  }
  const crs = json.crs?.properties?.name;
  if (crs && !/CRS84|4326/i.test(crs)) return { drafts: [], rejected: [`Coordinate system ${crs} is not WGS84 longitude/latitude`] };
  if (json.coordinateSystem && !/^(wgs84|epsg:4326|crs84)$/i.test(json.coordinateSystem)) return { drafts: [], rejected: [`Coordinate system ${json.coordinateSystem} is not WGS84 longitude/latitude`] };
  const drafts = [];
  json.features.forEach((f, i) => {
    const p = f?.properties || {};
    const label = p.name || f?.id || `feature ${i + 1}`;
    if (f?.geometry?.type !== "Polygon") { rejected.push(`${label}: not a polygon`); return; }
    const ring = f.geometry.coordinates?.[0];
    if (!Array.isArray(ring) || ring.length < 4) { rejected.push(`${label}: outline too short`); return; }
    if (!ring.every((c) => Array.isArray(c) && isLonLat(c))) { rejected.push(`${label}: coordinates are not longitude, latitude`); return; }
    const source = String(p.source || fileName);
    const sourceId = String(p.sourceId ?? p.id ?? f.id ?? hash(JSON.stringify(ring)));
    drafts.push({
      key: recordKey(source, sourceId), source, sourceId, id: null, status: "draft",
      name: String(p.name || ""), kind: String(p.kind || "surface"),
      geometryKind: GEOMETRY_KINDS.includes(p.geometryKind) ? p.geometryKind : "manual",
      geometryConfidence: Number.isFinite(p.geometryConfidence) ? p.geometryConfidence : null,
      occupancy: "unknown",
      capacity: Number.isFinite(p.capacity) ? p.capacity : null,
      accessible: Number.isFinite(p.accessible) ? p.accessible : null,
      ring: closeRing(ring.map(([lon, lat]) => [round(lon), round(lat)])),
      attribution: String(p.attribution || ""), place: String(p.place || ""), importedAt: now,
    });
  });
  return { drafts, rejected };
}

export function loadStore(storage = globalThis.localStorage) {
  try { const v = JSON.parse(storage?.getItem(STORE_KEY) || "null"); return v?.records ? v : emptyStore(); } catch { return emptyStore(); }
}
export function saveStore(store, storage = globalThis.localStorage) {
  try { storage?.setItem(STORE_KEY, JSON.stringify(store)); } catch { /* storage full or blocked */ }
}
