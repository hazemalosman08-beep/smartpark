import test from "node:test";
import assert from "node:assert/strict";
import { approve, discard, draftsFromGeoJson, draftsFromOsm, emptyStore, mergeDrafts, parkingPoints, toGeoJson, visibleRecords } from "../../src/lib/world/lotDrafts.js";

const bounds = { minlat: 42.49, maxlat: 42.50, minlon: -83.38, maxlon: -83.36 };
const square = (x, y, s = 40) => [{ x, y }, { x: x + s, y }, { x: x + s, y: y + s }, { x, y: y + s }];
const osm = {
  name: "Orchard Ridge (test)", bounds,
  parking: [
    { id: "way/1", name: "Lot A", outer: square(0, 0), kind: "surface", capacity: 120, accessible: 6 },
    { id: "way/2", name: "", outer: square(100, 0), kind: "surface", capacity: null },
    { id: "node/3", name: "Pt", outer: square(200, 0, 5), point: true },
    { id: "way/4", name: "one space", outer: square(300, 0, 3), space: true },
    { id: "way/5", name: "Next door", outer: square(400, 0), inComplex: false },
  ],
};

test("OSM lots become drafts in lon/lat order with unknown occupancy and no invented capacity", () => {
  const d = draftsFromOsm(osm);
  assert.equal(d.length, 2);
  for (const r of d) {
    assert.equal(r.status, "draft"); assert.equal(r.id, null); assert.equal(r.occupancy, "unknown"); assert.equal(r.geometryKind, "mapped");
    const [lon, lat] = r.ring[0];
    assert.ok(lon < -83 && lon > -84 && lat > 42 && lat < 43, "lon first, lat second");
    assert.deepEqual(r.ring[0], r.ring[r.ring.length - 1], "closed ring");
  }
  assert.equal(d[0].capacity, 120); assert.equal(d[0].accessible, 6);
  assert.equal(d[1].capacity, null); assert.equal(d[1].accessible, null);
  assert.equal(parkingPoints(osm).length, 1, "points kept apart from outlines");
});

test("dedupe by source and id; approved records are never overwritten", () => {
  let { store, added } = mergeDrafts(emptyStore(), draftsFromOsm(osm));
  assert.equal(added, 2);
  store = approve(store, "osm:way/1");
  const id = store.records["osm:way/1"].id;
  assert.match(id, /^lot-/);
  const moved = draftsFromOsm({ ...osm, parking: osm.parking.map((p) => ({ ...p, outer: square(5, 5), name: "changed" })) });
  const r = mergeDrafts(store, moved);
  assert.equal(r.keptApproved, 1); assert.equal(r.updated, 1); assert.equal(r.added, 0);
  assert.equal(r.store.records["osm:way/1"].name, "Lot A");
  assert.equal(r.store.records["osm:way/1"].id, id);
  assert.equal(Object.keys(r.store.records).length, 2);
  assert.equal(discard(r.store, "osm:way/1"), r.store, "approved not discarded");
  assert.equal(Object.keys(discard(r.store, "osm:way/2").records).length, 1);
});

test("GeoJSON round trip keeps lon/lat; imports are drafts", () => {
  let { store } = mergeDrafts(emptyStore(), draftsFromOsm(osm));
  store = approve(store, "osm:way/1");
  const gj = toGeoJson(store);
  assert.equal(gj.features.length, 2);
  const back = draftsFromGeoJson(gj);
  assert.equal(back.rejected.length, 0);
  assert.ok(back.drafts.every((d) => d.status === "draft" && d.id === null && d.occupancy === "unknown"));
  const r = mergeDrafts(store, back.drafts);
  assert.equal(r.keptApproved, 1);
});

test("pixel JSON, other coordinate systems and lat/lon swaps are rejected", () => {
  assert.match(draftsFromGeoJson({ spaces: [{ x: 1, y: 2 }], sourceWidthPx: 800 }).rejected[0], /pixel/);
  assert.match(draftsFromGeoJson({ type: "FeatureCollection", crs: { properties: { name: "EPSG:3857" } }, features: [] }).rejected[0], /not WGS84/);
  const pix = { type: "FeatureCollection", features: [{ type: "Feature", properties: { name: "px" }, geometry: { type: "Polygon", coordinates: [[[10, 20], [900, 20], [900, 400], [10, 20]]] } }] };
  const r = draftsFromGeoJson(pix);
  assert.equal(r.drafts.length, 0); assert.match(r.rejected[0], /longitude, latitude/);
});

test("inferred geometry is hidden unless asked for", () => {
  const gj = { type: "FeatureCollection", features: [
    { type: "Feature", properties: { source: "scan", id: "a", geometryKind: "inferred" }, geometry: { type: "Polygon", coordinates: [[[-83, 42], [-83.001, 42], [-83.001, 42.001], [-83, 42]]] } },
    { type: "Feature", properties: { source: "scan", id: "b", geometryKind: "detected" }, geometry: { type: "Polygon", coordinates: [[[-83, 42], [-83.001, 42], [-83.001, 42.001], [-83, 42]]] } },
  ] };
  const { store } = mergeDrafts(emptyStore(), draftsFromGeoJson(gj).drafts);
  assert.equal(visibleRecords(store).length, 1);
  assert.equal(visibleRecords(store, { includeInferred: true }).length, 2);
});

// ---- SmartPark World (public/smartpark-world-v3) ----
import { readFileSync } from "node:fs";
import { draftFromWorldLot, draftsFromWorldExport, osmIdOf, spaceKind } from "../../src/lib/world/lotDrafts.js";
const orchard = JSON.parse(readFileSync(new URL("../../public/smartpark-world-v3/orchard-ridge.geojson", import.meta.url), "utf8"));

test("World export: every Orchard Ridge lot becomes a draft with its spaces, kinds kept apart", () => {
  const { drafts, rejected } = draftsFromWorldExport(orchard);
  assert.equal(rejected.length, 0);
  assert.equal(drafts.length, 10);
  const spaces = drafts.flatMap((d) => d.spaces);
  assert.equal(spaces.length, 1688); // v3 data: 25 more detected spaces than v1
  assert.equal(new Set(spaces.map((s) => s.sourceId)).size, 1688);
  const kinds = spaces.reduce((m, s) => ({ ...m, [s.kind]: (m[s.kind] || 0) + 1 }), {});
  assert.deepEqual(kinds, { estimated: 745, detected: 943 });
  for (const d of drafts) {
    assert.equal(d.status, "draft"); assert.equal(d.id, null); assert.equal(d.occupancy, "unknown");
    const [lon, lat] = d.ring[0];
    assert.ok(lon < -83 && lat > 42, "lon, lat order");
  }
  assert.equal(drafts.find((d) => d.outlineSource === "NAIP trace").geometryKind, "traced");
});

test("World: approval gives stable lot and space ids; a later preview never overwrites it", () => {
  const { drafts } = draftsFromWorldExport(orchard);
  let { store } = mergeDrafts(emptyStore(), drafts);
  const key = drafts[0].key;
  store = approve(store, key);
  const a = store.records[key];
  assert.match(a.id, /^lot-/);
  assert.ok(a.spaces.every((s) => s.id && s.id.startsWith(a.id)));
  assert.equal(new Set(a.spaces.map((s) => s.id)).size, a.spaces.length);
  const preview = { ...drafts[0], spaces: drafts[0].spaces.slice(0, 3) };
  const r = mergeDrafts(store, [preview]);
  assert.equal(r.keptApproved, 1);
  assert.equal(r.store.records[key].spaces.length, a.spaces.length);
  // Export round trip carries the spaces with occupancy unknown.
  const gj = toGeoJson(r.store);
  assert.ok(gj.features.filter((f) => f.properties.lot).every((f) => f.properties.occupancy === "unknown"));
});

test("World: pixel JSON and point-only lots are refused; ids map to map lots", () => {
  assert.match(draftsFromWorldExport({ width: 800, height: 600, spaces: [] }).rejected[0], /Pixel/);
  assert.match(draftFromWorldLot({ id: "osm-n1", name: "Pin", pos: [-83, 42], spaces: [] }).rejected, /no lot outline/);
  assert.equal(osmIdOf("osm-w68992669"), "way/68992669");
  assert.equal(osmIdOf("235765763", "OpenStreetMap"), "way/235765763");
  assert.equal(osmIdOf("custom-1", "manual"), null);
  assert.equal(spaceKind("inferred"), "inferred"); assert.equal(spaceKind("aisle estimate"), "estimated"); assert.equal(spaceKind("manual row"), "manual");
});

test("v3 space labels stay apart: manual rows, aisle estimates, proposals, detections", () => {
  assert.equal(spaceKind("Manual estimate"), "manual"); // a row the user mapped
  assert.equal(spaceKind("manual"), "manual"); // a row added in the scan review
  assert.equal(spaceKind("Manual aisle estimate"), "estimated"); // user-marked aisle, assumed spacing
  assert.equal(spaceKind("Layout proposal"), "proposed"); // hypothetical design
  assert.equal(spaceKind("detected"), "detected");
  assert.equal(spaceKind("calibrated row estimate"), "estimated");
});
