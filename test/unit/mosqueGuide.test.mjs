import test from "node:test";
import assert from "node:assert/strict";
import { siteBuildings } from "../../src/lib/world/siteBuildings.js";
import { findBuildings, mapBuildings, clickedRoof, containsBuilding } from "../../src/lib/world/buildingSearch.js";
import { guideBuildings } from "../../src/lib/world/guideBuildings.js";
import { withGuideLandmarks } from "../../src/lib/world/guideLandmarks.js";
import { demoPreset, directionsDemo } from "../../src/lib/world/directionsDemo.js";
import { deriveLot } from "../../src/lib/vision/lot.js";

const mosque = siteBuildings.find((s) => s.name === "Muslim Community Mosque");
const pin = { name: mosque.name, centre: [-83.4016478061676, 42.49896196208334] };
const north = { id: "osm-w963072837", pos: [-83.4009182453, 42.499487992] };
const rect = (x, y, w, h) => [
  [x, y],
  [x + w, y],
  [x + w, y + h],
  [x, y + h],
  [x, y],
];
const tile = (coordinates, poi) => ({
  getZoom: () => 16,
  getSource: () => true,
  querySourceFeatures: (_, { sourceLayer }) =>
    sourceLayer === "building"
      ? [{ geometry: { type: "MultiPolygon", coordinates }, properties: { render_height: 5 } }]
      : [
          {
            properties: { name: poi.name, class: "place_of_worship" },
            geometry: { type: "Point", coordinates: poi.centre },
          },
        ],
});
test("Farmington Hills search resolves to a roof with the actual place-of-worship pin inside", () => {
  assert.ok(containsBuilding(mosque.shape, pin.centre));
  assert.ok(containsBuilding(mosque.shape, mosque.centre));
  assert.equal(findBuildings(siteBuildings, "muslim community mosque farmington hills", "all", [-83, 42])[0], mosque);
  assert.deepEqual(findBuildings([pin, ...siteBuildings], "Muslim Community Mosque", "all", pin.centre), [mosque]);
});
test("map taps and directions select the correct part of a grouped feature, excluding courtyards", () => {
  const ring = rect(-83.402, 42.5, 0.0003, 0.0003),
    hole = rect(-83.4019, 42.5001, 0.0001, 0.0001);
  const coordinates = [[ring, hole], [mosque.shape.ring]];
  const geometry = { type: "MultiPolygon", coordinates };
  assert.equal(clickedRoof(geometry, pin.centre).ring, mosque.shape.ring);
  assert.equal(clickedRoof(geometry, [-83.40185, 42.50015]), null);
  assert.deepEqual(clickedRoof(geometry, [-83.40195, 42.50005]).holes, [hole]);
  const parts = mapBuildings(tile(coordinates, pin), north);
  const roofs = parts.filter((b) => b.shape);
  assert.equal(roofs.length, 2);
  assert.deepEqual(roofs[0].shape.holes, [hole]);
  const { landmarks, destination } = guideBuildings(
    north,
    pin,
    roofs,
    parts.filter((b) => !b.shape),
  );
  assert.equal(landmarks.filter((b) => b.shape && containsBuilding(b.shape, pin.centre)).length, 1);
  assert.equal(destination.shape, mosque.shape);
});
test("unnamed grouped roofs resolve to a contained pin without a local building directory entry", () => {
  const lot = { pos: [2, 48] },
    library = { name: "West Library", centre: [2.0002, 48] };
  const near = rect(2.0001, 47.9999, 0.0002, 0.0002);
  const options = mapBuildings(tile([[rect(2.0008, 48, 0.0001, 0.0001)], [near]], library), lot);
  const result = guideBuildings(
    lot,
    null,
    options.filter((b) => b.shape),
    options.filter((b) => !b.shape),
  );
  assert.equal(result.destination.name, library.name);
  assert.equal(result.destination.shape.ring, near);
  assert.equal(result.destination.automatic, true);
});
test("north lot geometry takes priority and keeps one mapped mosque in directions even without tiles", () => {
  const spaces = Array.from({ length: 6 }, (_, i) => ({
    type: "Feature",
    properties: {},
    geometry: { type: "Polygon", coordinates: [rect(-83.4013 + i * 0.000033, 42.49946, 0.000032, 0.000048)] },
  }));
  const world = { ...north, spaces };
  const { destination, landmarks } = guideBuildings(world, null);
  assert.equal(destination.name, mosque.name);
  const feed = { ...directionsDemo(world, null, () => 0.9, destination), landmarks };
  assert.equal(feed.calibration.stalls.length, 6);
  assert.equal(feed.goal.name, mosque.name);
  for (const f of [feed, directionsDemo(null, feed, () => 0.7)]) {
    const lot = withGuideLandmarks(deriveLot(f.calibration), f, f.destination, f.landmarks);
    assert.equal(lot.footprints.length, 1);
    assert.equal(lot.footprints[0].points.length, mosque.shape.ring.length - 1);
    assert.equal(lot.landmarks.find((b) => b.id === lot.landmarkId).name, mosque.name);
  }
});
test("only an exact built-in site or matching OSM lot uses the mosque demo when stalls haven't loaded", () => {
  const original = demoPreset(north);
  const geometry = JSON.stringify(original.calibration);
  assert.equal(demoPreset({ id: "way/461598271" }), original);
  assert.equal(demoPreset({ id: "osm-w825", pos: north.pos }, mosque), undefined);
  assert.equal(demoPreset({ ...north, spaces: [{}] }), null);
  for (const feed of [directionsDemo(null, null, () => 0.85, mosque), directionsDemo(north, null, () => 0.85)]) {
    assert.equal(feed.demo, true);
    assert.equal(feed.lotName, original.lotName);
    assert.equal(feed.goal.name, mosque.name);
    const next = directionsDemo(null, feed, () => 0.8);
    const lot = withGuideLandmarks(deriveLot(next.calibration), next, next.destination);
    assert.equal(lot.footprints.length, 1);
    assert.equal(lot.landmarks[0].name, mosque.name);
  }
  assert.equal(JSON.stringify(original.calibration), geometry);
});
