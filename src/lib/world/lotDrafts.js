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
export const GEOMETRY_KINDS = ["mapped", "traced", "detected", "estimated", "proposed", "inferred", "manual"];
export const WORLD_SOURCE = "smartpark-world";

/** What kind of evidence a space has, from SmartPark World's source label. */
export function spaceKind(label = "") {
  const t = String(label).toLowerCase();
  if (/inferred/.test(t)) return "inferred";
  if (/proposal|proposed|hypothetical/.test(t)) return "proposed"; // a design only: aisles and spaces are hypothetical
  if (/^detected|paint/.test(t)) return "detected";
  if (/aisle/.test(t)) return "estimated"; // incl. "Manual aisle estimate": a user-marked aisle, spacing assumed
  if (/manual|user|hand|drawn/.test(t)) return "manual"; // rows the user mapped ("Manual estimate", "manual")
  return "estimated"; // calibrated rows, aisle estimates, photo guides
}
/** What kind of evidence a lot outline has. */
export function outlineKind(label = "") {
  const t = String(label).toLowerCase();
  if (/openstreetmap|^osm/.test(t)) return "mapped";
  if (/manual|user|drawn|custom/.test(t)) return "manual";
  if (/detect/.test(t)) return "detected";
  return "traced";
}
/** The map lot id ("way/123") behind a SmartPark World lot id, or null. */
export function osmIdOf(worldId, source = "OpenStreetMap") {
  const m = /^osm-([nwr])(\d+)$/.exec(String(worldId));
  if (m) return `${{ n: "node", w: "way", r: "relation" }[m[1]]}/${m[2]}`;
  return /^\d+$/.test(String(worldId)) && /openstreetmap/i.test(source) ? `way/${worldId}` : null;
}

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
  const id = `lot-${hash(key)}`;
  const spaces = r.spaces?.map((sp) => ({ ...sp, id: `${id}-${hash(sp.sourceId)}` }));
  return { ...store, records: { ...store.records, [key]: { ...r, status: "approved", id, ...(spaces ? { spaces } : {}), approvedAt: now } } };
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
    })).concat(visibleRecords(store, opts).flatMap((r) => (r.spaces || [])
      .filter((sp) => opts.includeInferred || sp.kind !== "inferred")
      .map((sp) => ({
        type: "Feature",
        id: sp.id || `${r.key}#${sp.sourceId}`,
        geometry: { type: "Polygon", coordinates: [sp.ring] },
        properties: { id: sp.id || null, lot: r.id || r.key, sourceId: sp.sourceId, status: r.status, geometryKind: sp.kind, sourceLabel: sp.label, occupancy: "unknown", reviewRequired: r.status !== "approved" },
      })))),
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

const ringOf = (coords) => (Array.isArray(coords) && coords.length >= 4 && coords.every((c) => Array.isArray(c) && isLonLat(c)) ? closeRing(coords.map(([lon, lat]) => [round(lon), round(lat)])) : null);
const spaceFrom = (f) => {
  const p = f?.properties || {};
  const ring = f?.geometry?.type === "Polygon" ? ringOf(f.geometry.coordinates?.[0]) : null;
  return ring && p.id != null ? { sourceId: String(p.id), id: null, kind: spaceKind(p.source), label: String(p.source || ""), evidence: p.evidence || null, imagery: p.imagery || null, ring } : null;
};

/**
 * A SmartPark World lot (from its onDraft, onLayout or onLot events) as a
 * draft record with its spaces. Returns { draft } or { rejected: reason }.
 * Every space keeps its own evidence label; occupancy is always unknown.
 */
export function draftFromWorldLot(lot, { event = "draft", now = new Date().toISOString() } = {}) {
  if (!lot || lot.id == null) return { rejected: "No lot" };
  const ring = ringOf(lot.ring);
  if (!ring) return { rejected: `${lot.name || lot.id}: no lot outline in longitude, latitude (a point-only lot needs an outline first)` };
  const spaces = (lot.spaces || []).map(spaceFrom).filter(Boolean);
  const cap = Number.parseInt(lot.capacity, 10);
  return {
    draft: {
      key: recordKey(WORLD_SOURCE, lot.id), source: WORLD_SOURCE, sourceId: String(lot.id), id: null, status: "draft",
      name: String(lot.name || ""), kind: String(lot.parking || "surface"), access: lot.access || null,
      geometryKind: outlineKind(lot.source), outlineSource: String(lot.source || ""), geometryConfidence: null,
      occupancy: "unknown",
      capacity: Number.isFinite(cap) && String(cap) === String(lot.capacity).trim() ? cap : null, // as the source reports it
      accessible: null,
      ring, spaces, event,
      attribution: /openstreetmap/i.test(lot.source || "") ? "© OpenStreetMap contributors (ODbL)" : String(lot.source || ""),
      place: "", importedAt: now,
    },
  };
}

/**
 * SmartPark World's export (onExport): a FeatureCollection of a lot outline
 * and its spaces (properties.lot), or pixel JSON (rejected: not on the map).
 * Returns { drafts, rejected }.
 */
export function draftsFromWorldExport(data, opts = {}) {
  if (!data || typeof data !== "object") return { drafts: [], rejected: ["Not JSON"] };
  if (data.type !== "FeatureCollection" || !Array.isArray(data.features)) {
    const pixel = Array.isArray(data.spaces) || data.sourceWidthPx || data.width || /pixel/i.test(String(data.coordinateSystem || data.crs || ""));
    return { drafts: [], rejected: [pixel ? "Pixel positions in a photo, not map coordinates: not imported. Scan with the photo's map edges to get GeoJSON." : "Not a GeoJSON FeatureCollection"] };
  }
  const crs = data.crs?.properties?.name;
  if (crs && !/CRS84|4326/i.test(crs)) return { drafts: [], rejected: [`Coordinate system ${crs} is not WGS84 longitude/latitude`] };
  const lots = new Map(), spaces = new Map(), rejected = [];
  for (const f of data.features) {
    const p = f?.properties || {};
    if (p.lot != null) { const k = String(p.lot); if (!spaces.has(k)) spaces.set(k, []); spaces.get(k).push(f); continue; }
    if (p.id == null && f?.id == null) { rejected.push("An outline without an id"); continue; }
    lots.set(String(p.id ?? f.id), f);
  }
  const drafts = [];
  for (const [id, f] of lots) {
    const p = f.properties || {};
    const r = draftFromWorldLot({ id, name: p.name, source: p.source, access: p.access, capacity: p.capacity, ring: f.geometry?.type === "Polygon" ? f.geometry.coordinates?.[0] : null, spaces: spaces.get(id) || [] }, { ...opts, event: "export" });
    if (r.draft) drafts.push(r.draft); else rejected.push(r.rejected);
  }
  for (const [id, list] of spaces) if (!lots.has(id)) rejected.push(`${list.length} spaces of lot ${id} without the lot outline`);
  return { drafts, rejected };
}
