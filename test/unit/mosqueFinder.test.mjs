import test from "node:test";
import assert from "node:assert/strict";
import { mosqueFinder, mosqueStarts } from "../../src/lib/world/mosqueFinder.js";
import { mosqueAccess } from "../../src/lib/world/lotLinks.js";
import { aim, cameraFix } from "../../src/lib/finder.js";
import { pointInPolygon } from "../../src/lib/vision/geometry.js";

test("mosque test starts outside the building, pointing north with the car at the east edge", () => {
  const car = mosqueFinder();
  const { practiceStart: start, layout } = car;
  assert.equal(car.simulated, true);
  assert.equal(car.label, "E-G29");
  assert.equal(layout.rows.length, 281);
  assert.equal(layout.labels[layout.target], car.label);
  assert.equal(layout.parked.includes(layout.target), false);
  const eastEdge = (ring) => Math.max(...ring.map((p) => p[0]));
  assert.equal(eastEdge(layout.rows[layout.target]), Math.max(...layout.rows.map(eastEdge)));
  assert.ok(layout.buildings.length > 0);
  for (const poly of [...layout.buildings, ...layout.rows])
    assert.equal(
      pointInPolygon(
        start.position,
        poly.map(([x, y]) => ({ x, y })),
      ),
      false,
    );
  assert.equal(start.id, "building");
  assert.equal(start.heading, 0);
  assert.equal(start.distance, 200);
  assert.equal(start.bearing, 87);
  assert.equal(aim(start.position, { heading: start.heading }).near, false);
  assert.ok(Math.abs(aim(start.position, { heading: start.bearing }).delta) < 0.5);
});
test("both alternate starts match the road gates, preserving the simulated car", () => {
  const fixed = mosqueFinder();
  for (const gate of mosqueAccess) {
    const opt = mosqueStarts.find((s) => s.label === gate.label);
    const car = mosqueFinder(opt.id);
    const [longitude, latitude] = gate.path[0];
    const fix = cameraFix(car.point, { timestamp: 500, coords: { longitude, latitude, accuracy: 6 } }, 500);
    assert.deepEqual(car.point, fixed.point);
    assert.deepEqual(car.layout.parked, fixed.layout.parked);
    assert.deepEqual(car.practiceStart.position, { ...fix, accuracy: 0 });
  }
  assert.equal(mosqueFinder("invalid").practiceStart.id, "building");
});
