import test from "node:test";
import assert from "node:assert/strict";
import { availability, availabilityText, arrivalHint, rankParking, stillPermitted } from "../../src/lib/availability.js";
import { feedOccupancy, readingFromSpaces } from "../../src/lib/campusFeeds.js";
import { liveOnWorld } from "../../src/lib/world/worldHost.js";
import { overviewRows } from "../../src/lib/staffOverview.js";

const now = 1_800_000_000_000;
const lot = { id: "osm-w539246839" };
const feed = { id: "example", lotId: "way/539246839", camera: {}, place: "example",
  calibration: { stalls: [{ id: "A" }, { id: "B" }], entrance: { x: 0, y: 0 } },
  reading: readingFromSpaces([["A","f"],["B","o"]], now) };

test("timestamps expire without any incoming events", () => {
  for (const [age, state] of [[0,"live"], [14999,"live"], [15000,"recent"], [60000,"recent"], [60001,"unverified"]]) {
    const view = liveOnWorld([lot], [feed], now + age).get(lot.id);
    assert.equal(view.state, state);
    assert.equal(view.free, age > 60000 ? null : 1);
    assert.equal(feedOccupancy([feed], feed.place, now + age).get(feed.lotId).state, state);
  }
});

test("an old camera cannot advertise free spots on the map, in the guide or in staff totals", () => {
  const old = { ...feed, reading: { ...feed.reading, at: now - 30 * 60000, free: 12, total: 43 } };
  const map = liveOnWorld([lot], [old], now).get(lot.id);
  assert.equal(availabilityText(map), "Availability unverified");
  assert.equal(availabilityText(availability(old, now)), availabilityText(map));
  const [staff] = overviewRows([old], {}, now);
  assert.deepEqual([staff.free, staff.taken, staff.unknown], [0, 0, 2]);
});

test("invalid, empty or offline readings never become fresh availability", () => {
  for (const reading of [{}, { ...feed.reading, at: now + 60000 }, { ...feed.reading, at: null }, { ...feed.reading, free: -1 },
    { ...feed.reading, free: 9 }, readingFromSpaces([["A", "u"]], now)]) {
    assert.equal(availability({ ...feed, reading }, now).stale, true);
  }
  const offline = availability({ ...feed, camera: { online: false } }, now);
  assert.equal(availabilityText(offline), "Camera offline");
  assert.equal(offline.free, null);
  assert.equal(availabilityText(null), "Occupancy unknown");
});

test("the newest reading wins and simulations cannot replace camera data", () => {
  const old = { ...feed, id: "old", reading: { ...feed.reading, at: now - 120000 } };
  const mock = { ...feed, id: "mock", demo: true };
  assert.equal(liveOnWorld([lot], [mock, old, feed], now).get(lot.id).feed.id, feed.id);
  assert.equal(liveOnWorld([lot], [mock], now).size, 0);
  assert.equal(availability(mock, now).label, "DEMO");
});

test("ranking honors access, fresh observations, walking distance and zero availability", () => {
  const nearby = ["private", "unknown", "full", "recent", "near", "far"].map((id, i) =>
    ({ lot: { id, access: i ? "yes" : "private" }, d: 10 * (i + 1) }));
  const live = availability(feed, now);
  const map = new Map([["near", live], ["private", live], ["far", live], ["recent", availability(feed, now + 20000)], ["full", { ...live, free: 0 }]]);
  assert.deepEqual(rankParking(nearby, map).map(x => x.lot.id), ["near","far","recent","unknown"]);
  const permits = { private: "private" };
  assert.equal(rankParking(nearby, map, permits)[0].lot.id, "private");
  assert.equal(stillPermitted({ id: "private", access: "permit" }, permits), false);
  assert.equal(stillPermitted({ id: "other", access: "private" }, permits), false);
  assert.equal(stillPermitted({ id: "closed", access: "no" }, { closed: "no" }), false);
});

test("denied permissions explain the manual fallback", () => {
  assert.match(arrivalHint(false, true), /Location unavailable/);
  assert.match(arrivalHint(true, false), /Alerts are off/);
  assert.match(arrivalHint(true, true), /Keep SmartPark open/);
});

test("local occupancy history counts only observed stalls, keeps gaps and drops old or simulated readings", async () => {
  const {recordOccupancy, occupancyHours} = await import("../../src/lib/cameraHistory.js");
  const data = new Map();
  const storage = { getItem: k => data.get(k), setItem: (k, v) => data.set(k, v) };
  recordOccupancy({...feed, demo:true}, now, storage);
  recordOccupancy(feed, now+120000, storage);
  assert.equal(data.size, 0);
  recordOccupancy(feed,now,storage);
  recordOccupancy(feed,now+1000,storage);
  assert.equal(JSON.parse([...data.values()][0]).length, 1);
  assert.equal(occupancyHours(["example"],now,storage).at(-1).percent,50);
  assert.equal(occupancyHours(["example"],now+86400000,storage).every(x=>x.percent===null),true);
});
