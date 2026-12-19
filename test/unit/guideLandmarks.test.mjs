import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { withGuideLandmarks } from "../../src/lib/world/guideLandmarks.js";
import { directionsDemo, takeDemoSpace } from "../../src/lib/world/directionsDemo.js";
import { deriveLot } from "../../src/lib/vision/lot.js";
import { orchardBuildings } from "../../src/lib/world/buildingSearch.js";
const lot = { metersPerUnit: 1, stalls: [{ centroid: { x: 0, y: 0 } }], buildings: [], footprints: [] };
const coord = (x, y) => [x / 111320, -y / 110540];
const feed = { calibration: { geo: { turn: 0, x0: 0, y0: 0, lon0: 0, lat0: 0 } } };
function block(name, x, y, r = 3) {
  return {
    name,
    centre: coord(x, y),
    shape: {
      height: 12,
      ring: [coord(x - r, y - r), coord(x + r, y - r), coord(x + r, y + r), coord(x - r, y + r), coord(x - r, y - r)],
    },
  };
}
test("guide keeps nearby walls even if the centre is far, omitting remote and repeated roofs", () => {
  const dest = block("North Building", 90, 1, 33);
  const result = withGuideLandmarks(lot, feed, dest, [dest, block("Mosque", -20, 10), block("Remote", 0, 64)]);
  assert.deepEqual(
    result.landmarks.map((b) => b.name),
    ["North Building", "Mosque"],
  );
  assert.equal(result.footprints.length, 2);
  assert.equal(result.footprints[0].height, 12);
  assert.equal(result.landmarkId, result.buildings[0].id);
  assert.equal(lot.footprints.length, 0);
  assert.equal(result.stalls, lot.stalls);
  assert.equal(result.building, undefined);
});
test("building pin and unnamed outline combine, an isolated pin never invents a footprint", () => {
  const pin = { name: "Library", centre: coord(12, 2) };
  const result = withGuideLandmarks(lot, feed, pin, [block("Nearest building", 12, 2)]);
  assert.equal(result.footprints.length, 1);
  assert.equal(result.landmarks[0].name, "Library");
  assert.equal(withGuideLandmarks(lot, feed, pin, []).footprints.length, 0);
  assert.equal(withGuideLandmarks(lot, { calibration: {} }, pin, [pin]), lot);
  assert.equal(withGuideLandmarks(lot, feed, null, [null, { centre: [NaN, 1] }]), lot);
});
test("rotation, camera scale and placement corrections stay aligned with the lot", () => {
  const dest = block("Hall", 10, 6);
  const rotated = withGuideLandmarks(
    lot,
    { calibration: { geo: { ...feed.calibration.geo, turn: Math.PI / 2 } } },
    dest,
  );
  assert.ok(Math.abs(rotated.buildings[0].x + 6) < 1e-6);
  assert.ok(Math.abs(rotated.buildings[0].y - 10) < 1e-6);
  const camera = withGuideLandmarks(
    lot,
    {
      calibration: {},
      auto: { lon: 0, lat: 0, angle: 0, mpu: 2, pcx: 0, pcy: 0 },
      placement: { dx: 2, dy: 2, flip: true },
    },
    dest,
  );
  assert.ok(Math.abs(camera.buildings[0].x + 4) < 1e-6);
  assert.ok(Math.abs(camera.buildings[0].y - 2) < 1e-6);
});
test("Orchard Ridge Lot 4 carries campus buildings through rerouting and shuffle without changing the target", () => {
  const lots = JSON.parse(readFileSync(new URL("../fixtures/orchard-ridge-world-lots.json", import.meta.url)));
  const { buildings } = JSON.parse(
    readFileSync(new URL("../../public/smartpark-world-v3/campus.json", import.meta.url)),
  );
  const landmarks = orchardBuildings(buildings, []);
  const f = landmarks.find((b) => b.name === "F Building");
  const demo = {
    ...directionsDemo(
      lots.find((l) => l.name === "Lot 4"),
      null,
      () => 0.75,
      f,
    ),
    landmarks,
  };
  for (const t of [demo, takeDemoSpace(demo, demo.targetId), directionsDemo(null, demo, () => 0.75)]) {
    const initial = t.targetId;
    const view = withGuideLandmarks(deriveLot(t.calibration), t, t.destination, t.landmarks);
    assert.equal(view.buildings.find((b) => b.id === view.landmarkId).name, "F Building");
    assert.ok(view.landmarks.some((b) => b.name === "E Building"));
    assert.ok(!view.landmarks.some((b) => b.name === "H Building"));
    assert.equal(initial, t.targetId);
  }
});
