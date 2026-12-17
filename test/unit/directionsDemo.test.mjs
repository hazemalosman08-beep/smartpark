import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { directionsDemo } from "../../src/lib/world/directionsDemo.js";
import { feedStatuses } from "../../src/lib/campusFeeds.js";
import { buildLaneGraph, deriveLot, directionsFor, routeToStall } from "../../src/lib/vision/lot.js";

const lots = JSON.parse(readFileSync(new URL("../fixtures/orchard-ridge-world-lots.json", import.meta.url)));

function check(trip) {
  const lot = deriveLot(trip.calibration);
  const target = lot.stalls.find(s => s.id === trip.targetId);
  assert.ok(target && !target.blocked && !["accessible", "reserved"].includes(target.kind));
  assert.equal(trip.demo, true);
  assert.equal(trip.reading.total, lot.stalls.length);
  assert.ok(trip.reading.occupied > 0 && trip.reading.free > 0);
  assert.equal(feedStatuses(trip).get(target.id).status, "free");
  const route = routeToStall(lot, buildLaneGraph(lot.lanes), target);
  assert.ok(route.length > 2);
  assert.ok(directionsFor(route, target, lot.metersPerUnit).at(-1).text.includes(target.label));
}

test("directions test keeps a reachable open space and occupied cars even on extreme rolls", () => {
  for (const n of [0, 0.65, 0.999999]) {
    for (const lot of [null, { ...lots[0], spaces: lots[0].spaces.slice(0, 3) }]) {
      check(directionsDemo(lot, null, () => n));
    }
  }
  assert.equal(directionsDemo({ spaces: [] }), null);
});

test("shuffle reroutes from the entrance on every Orchard Ridge lot, without editing the map or reading", () => {
  let seed = 1337;
  const roll = () => ((seed = (1664525 * seed + 1013904223) >>> 0) / 4294967296);
  const before = JSON.stringify(lots);
  for (const lot of [null, ...lots]) {
    const trip = directionsDemo(lot, null, roll);
    check(trip);
    const original = JSON.stringify(trip);
    const next = directionsDemo(null, trip, roll);
    check(next);
    assert.equal(next.calibration, trip.calibration);
    assert.notEqual(trip.targetId, next.targetId);
    assert.equal(feedStatuses(next).get(trip.targetId).status, "occupied");
    assert.equal(JSON.stringify(trip), original);
  }
  assert.equal(JSON.stringify(lots), before);
});
