import test from "node:test";
import assert from "node:assert/strict";
import { lotOffer, readingLabel, readChoices } from "../../src/lib/driverChoices.js";
import { cameraCoverage, forecast, urgency } from "../../src/lib/operations.js";
import { walkPlan } from "../../src/lib/walkPlan.js";
import { parkHere, getParked, clearParked } from "../../src/lib/parkedCar.js";
import { deriveLot, sampleCalibration } from "../../src/lib/vision/lot.js";
import { closestSpace } from "../../src/lib/world/parkingTarget.js";
import { availability } from "../../src/lib/availability.js";
import { feedStatuses, readingFromSpaces } from "../../src/lib/campusFeeds.js";

function fixture() {
  const calibration = sampleCalibration();
  calibration.stalls[1].kind = "ev";
  calibration.stalls[2].kind = "accessible";
  calibration.stalls[3].kind = "reserved";
  calibration.stalls[4].kind = "ev";
  calibration.stalls[4].accessible = true;
  calibration.stalls[5].kind = "ev";
  calibration.stalls[5].restricted = true;
  calibration.building = { x: 44, y: 1, name: "Library" };
  return {
    id: "cam",
    camera: true,
    calibration,
    reading: readingFromSpaces(
      calibration.stalls.map((s, i) => [s.id, i < 6 ? "f" : i === 6 ? "u" : "o"]),
      Date.now(),
    ),
  };
}
test("a held bay, a stale reading and a practice feed cannot support a live recommendation", () => {
  const feed = fixture(),
    info = { feed, ...availability(feed) };
  assert.equal(lotOffer(info), 1);
  assert.equal(lotOffer({ ...info, held: new Set(["cam|" + feed.calibration.stalls[0].id]) }), 0);
  assert.equal(lotOffer({ ...info, simulated: true }), null);
  const stale = { feed, ...availability(feed, feed.reading.at + 61000) };
  assert.equal(lotOffer(stale), null);
  assert.match(readingLabel(stale, Date.now()), /No recent/);
  assert.equal(lotOffer({ ...info, feed: { ...feed, calibration: { stalls: [] } } }), null);
  assert.deepEqual(readChoices(), { accessible: false, ev: false, favorites: [] });
});
test("EV, accessible and combined filters agree with the guide and cannot override restrictions", () => {
  const feed = fixture(),
    lot = deriveLot(feed.calibration);
  for (const [ev, accessible, i] of [
    [false, false, 0],
    [true, false, 1],
    [false, true, 2],
    [true, true, 4],
  ]) {
    assert.equal(lotOffer({ feed, ...availability(feed) }, { ev, accessible }), 1);
    const goal = closestSpace(feed, null, feedStatuses(feed), lot, undefined, accessible, { ev, limit: 5 });
    assert.equal(goal.targetId, lot.stalls[i].id);
    assert.deepEqual(goal.alternatives, []);
  }
});
test("coverage gaps survive check-ins and stale frames cannot count as camera evidence", () => {
  const feed = fixture(),
    id = feed.calibration.stalls[6].id;
  const fresh = cameraCoverage(feed, { [id]: { at: Date.now() } }, Date.now());
  assert.equal(fresh[6].status, "occupied");
  assert.equal(fresh[6].observed, false);
  assert.equal(fresh.filter((s) => s.observed).length, 35);
  assert.ok(cameraCoverage(feed, {}, feed.reading.at + 61000).every((s) => s.status === "unknown" && !s.observed));
  assert.ok(urgency({ health: { state: "offline" } }) > urgency({ health: { stale: true } }));
});
test("forecast only uses prior matching weekday hours with sufficient history", () => {
  const now = new Date(2026, 0, 28, 10).getTime(),
    h = now / 3600000;
  const a = { [h - 167]: 6, [h + 1]: 1000, [h - 166]: 88 };
  assert.equal(forecast({ a }, now)[0].expected, null);
  assert.equal(forecast({ a: { ...a, [h - 336]: 11, [h - 335]: 2 }, b: { [h - 335]: 2 } }, now)[0].expected, 5);
  assert.deepEqual(forecast(null, now), []);
});
test("walk plan uses a real door or an explicit building edge, never a pin alone", () => {
  const lot = deriveLot(fixture().calibration),
    stall = lot.stalls[0];
  const plan = walkPlan(lot, stall, { destinationId: "main" });
  assert.ok(plan.meters > 0 && !plan.edge);
  assert.equal(walkPlan({ ...lot, landmarkId: "osm-guide-pin" }, stall, {}), null);
  const edge = walkPlan(
    {
      ...lot,
      landmarkId: "b",
      footprints: [
        {
          id: "b",
          points: [
            { x: 1, y: 0 },
            { x: 30, y: 0 },
            { x: 30, y: -20 },
            { x: 1, y: -20 },
          ],
        },
      ],
    },
    stall,
    {},
  );
  assert.equal(edge.edge, true);
  assert.equal(edge.path.at(-1)[1], 0);
  const map = new Map();
  const store = { setItem: (k, v) => map.set(k, v), getItem: (k) => map.get(k), removeItem: (k) => map.delete(k) };
  parkHere({ lon: -83, lat: 42, walkPlan: plan }, store);
  assert.deepEqual(getParked(store).walkPlan.path, plan.path);
  clearParked(store);
  assert.equal(getParked(store), null);
  assert.equal(
    parkHere(
      { lon: -83, lat: 42 },
      {
        setItem: () => {
          throw Error();
        },
      },
    ),
    null,
  );
});
