import test from "node:test";
import assert from "node:assert/strict";
import {
  angle,
  offset,
  lotMemory,
  inFrame,
  cameraPose,
  cameraFix,
  aim,
  lens,
  bearingToCar,
} from "../../src/lib/finder.js";
import { parkHere, getParked, clearParked } from "../../src/lib/parkedCar.js";
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-5);
const rows = [9, 12, 15].map((x, id) => ({
  id,
  centroid: { x, y: 10 },
  poly: [
    { x: x - 1, y: 8 },
    { x: x + 1, y: 8 },
    { x: x + 1, y: 12 },
    { x: x - 1, y: 12 },
  ],
  status: "occupied",
}));
const lot = { stalls: rows, metersPerUnit: 2, footprints: [{ points: rows[0].poly }] };
test("real layout uses the projected axes, includes all spaces and omits occupancy", () => {
  const map = lotMemory(lot, rows[1], (p) => [-83 + (p.y - 10) / 111320, (p.x - 12) / 110540]);
  assert.ok(map.geographic);
  assert.equal(map.rows.length, 3);
  assert.deepEqual(map.rows[map.target], [
    [-2, 1],
    [-2, -1],
    [2, -1],
    [2, 1],
  ]);
  assert.deepEqual(map.buildings[0], map.rows[0]);
  assert.deepEqual(inFrame(map.frame, [12, 10]), [0, 0]);
  assert.ok(!JSON.stringify(map).includes("occupied"));
});
test("local sample never claims north and rejects a broken transform", () => {
  const map = lotMemory(lot, rows[0]);
  assert.equal(map.geographic, false);
  assert.deepEqual(inFrame(map.frame, [10, 11]), [2, 2]);
  assert.equal(
    lotMemory(lot, rows[0], (p) => (p.x === 9 ? [0, 0] : null)),
    null,
  );
});
test("turn cues take the short way over north and the international date line", () => {
  assert.equal(angle(1 - 359), 2);
  assert.equal(angle(359 - 1), -2);
  close(offset([179.999, 0], [-179.999, 0])[0], 222.64);
  close(bearingToCar({ x: -14, y: 0 }), 90);
});
test("Android and Apple readings need a usable heading and upright camera", () => {
  const e = { alpha: 270, beta: 90, gamma: 0 };
  assert.equal(cameraPose(e), null);
  close(cameraPose(e, true).heading, 90);
  close(cameraPose({ ...e, absolute: true }).heading, 90);
  close(cameraPose({ ...e, webkitCompassHeading: 359, webkitCompassAccuracy: 5 }).heading, -1);
  assert.equal(cameraPose({ ...e, webkitCompassHeading: 0, webkitCompassAccuracy: 55 }), null);
  assert.equal(cameraPose({ ...e, absolute: true, beta: 1 }), null);
  assert.equal(cameraPose({ ...e, absolute: true, alpha: null }), null);
});
test("GPS rejects stale, future and overly broad fixes", () => {
  const fix = { timestamp: 20000, coords: { longitude: 0, latitude: -20 / 110540, accuracy: 4 } };
  close(cameraFix([0, 0], fix, 22500).y, 20);
  assert.equal(cameraFix([0, 0], fix, 36000), null);
  assert.equal(cameraFix([0, 0], fix, 14000), null);
  fix.coords.accuracy = 35;
  assert.equal(cameraFix([0, 0], fix, 20100), null);
});
test("near, far and uncertain positions suppress bay guidance", () => {
  const pose = { heading: 0, accuracy: 9 };
  const target = (y, accuracy) => aim({ x: 0, y, accuracy }, pose);
  assert.ok(target(17, 4).showRows);
  assert.ok(!target(17, 12).showRows);
  assert.ok(!target(4, 5).showRows);
  assert.ok(target(4, 5).near);
  assert.ok(!target(200, 4).showRows);
  assert.equal(aim({ x: 0, y: 14, accuracy: 4 }, { heading: 90 }).delta, -90);
});
test("the camera clips behind-camera geometry instead of mirroring a car", () => {
  const p = lens(400, 800, { x: 0, y: 10 }, { heading: 0, pitch: 0, roll: 0 }, 0.5);
  assert.deepEqual(p.point([0, 0], 1.5), [200, 400]);
  assert.equal(p.point([0, 11]), null);
  assert.ok(p.point([1, 0])[0] > 200);
  const crossing = p.polygon([
    [-1, 9],
    [1, 9],
    [1, 11],
    [-1, 11],
  ]);
  assert.equal(crossing.length, 4);
  assert.ok(crossing.flat().every(Number.isFinite));
  assert.deepEqual(
    p.polygon([
      [0, 15],
      [1, 16],
      [1, 18],
    ]),
    [],
  );
});
test("forgetting removes the layout and storage pressure preserves the parking pin", () => {
  let v;
  const store = {
    getItem: () => v,
    setItem: (_, s) => {
      v = s;
    },
    removeItem: () => {
      v = null;
    },
  };
  const entry = {
    lat: 42.5,
    lon: -83.4,
    spaceLabel: "B8",
    layout: lotMemory(lot, rows[0]),
    walkPlan: { meters: 9 },
  };
  parkHere(entry, store);
  assert.equal(getParked(store).layout.rows.length, 3);
  clearParked(store);
  assert.equal(getParked(store), null);
  store.setItem = (_, s) => {
    if (JSON.parse(s).layout) throw Error("too large");
    v = s;
  };
  parkHere(entry, store);
  const saved = getParked(store);
  assert.equal(saved.layout, undefined);
  assert.equal(saved.walkPlan.meters, 9);
  assert.equal(saved.spaceLabel, "B8");
});
