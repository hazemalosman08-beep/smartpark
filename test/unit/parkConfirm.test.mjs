import test from "node:test";
import assert from "node:assert/strict";
import { distToPoly, inPoly, parkingCandidates, polyCentre, spaceAt } from "../../src/lib/parkConfirm.js";
import { getParked, parkHere } from "../../src/lib/parkedCar.js";

// One row of 2.7 m x 5.5 m spaces along x, starting at x = 0.
const sq = (x0) => [{ x: x0, y: 0 }, { x: x0 + 2.7, y: 0 }, { x: x0 + 2.7, y: 5.5 }, { x: x0, y: 5.5 }];
const lot = (statuses = {}) => ({ lotId: "way/1", feedId: "f1", spaces: Array.from({ length: 10 }, (_, i) => ({ id: `s${i}`, label: `A${i + 1}`, poly: sq(i * 2.7), status: statuses[`s${i}`] || "unknown" })) });

test("geometry helpers", () => {
  assert.ok(inPoly({ x: 1, y: 1 }, sq(0)));
  assert.ok(!inPoly({ x: 3, y: 1 }, sq(0)));
  assert.equal(distToPoly({ x: 1, y: 1 }, sq(0)), 0);
  assert.equal(distToPoly({ x: 1, y: 8.5 }, sq(0)), 3);
  assert.deepEqual(polyCentre(sq(0)), { x: 1.35, y: 2.75 });
});

test("the space under the GPS fix comes first, then its neighbours", () => {
  const c = parkingCandidates({ x: 2.7 * 4 + 1, y: 2 }, [lot()]);
  assert.equal(c[0].space.id, "s4");
  assert.deepEqual(new Set(c.slice(1, 3).map((x) => x.space.id)), new Set(["s3", "s5"]));
  assert.ok(c.length <= 6);
});

test("a space a camera sees taken drops behind a free neighbour", () => {
  const c = parkingCandidates({ x: 2.7 * 4 + 1, y: 2 }, [lot({ s4: "occupied" })]);
  assert.notEqual(c[0].space.id, "s4");
  assert.ok(c.some((x) => x.space.id === "s4")); // still offered: the camera may be wrong
});

test("nowhere near a mapped lot: no guess", () => {
  assert.deepEqual(parkingCandidates({ x: 500, y: 500 }, [lot()]), []);
  assert.deepEqual(parkingCandidates({ x: 0, y: 0 }, []), []);
});

test("tapping the map picks the space under the finger", () => {
  assert.equal(spaceAt({ x: 2.7 * 7 + 1, y: 3 }, [lot()]).space.label, "A8");
  assert.equal(spaceAt({ x: -5, y: 3 }, [lot()]), null);
});

test("the confirmed space is saved with the parked car", () => {
  const m = new Map(), s = { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, v), removeItem: (k) => m.delete(k) };
  parkHere({ lat: 42.5, lon: -83.4, lotId: "way/1", lotName: "Lot", spaceId: "s4", spaceLabel: "A5" }, s);
  assert.equal(getParked(s).spaceLabel, "A5");
  parkHere({ lat: 42.5, lon: -83.4 }, s);
  assert.equal(getParked(s).spaceId, "");
});
