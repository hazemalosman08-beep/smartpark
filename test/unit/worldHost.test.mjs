import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { buildingAt, distM, inRing, liveOnWorld, nearestLots, walkMin } from "../../src/lib/world/worldHost.js";

const campus = JSON.parse(readFileSync(new URL("../../public/smartpark-world-v3/campus.json", import.meta.url), "utf8"));
const named = (n) => campus.buildings.find(([name]) => name === n);

test("a tap on C Building finds it, and its closest lots are real campus lots, nearest first", () => {
  const j = named("C Building");
  assert.ok(j, "C Building is in campus.json");
  const c = j[1].reduce((a, q) => [a[0] + q[0] / j[1].length, a[1] + q[1] / j[1].length], [0, 0]);
  const b = buildingAt(campus.buildings, c);
  assert.equal(b.name, "C Building");
  const near = nearestLots(campus.lots, b.centre, 3);
  assert.equal(near.length, 3);
  assert.ok(near[0].d <= near[1].d && near[1].d <= near[2].d);
  assert.ok(near[0].d < 400, `closest lot ${near[0].lot.name} at ${Math.round(near[0].d)} m`);
});

test("no building in open ground; a point inside a lot does not list that lot", () => {
  assert.equal(buildingAt(campus.buildings, [-83.36, 42.5]), null);
  const lot = campus.lots[0];
  const inside = lot.ring.reduce((a, q) => [a[0] + q[0] / lot.ring.length, a[1] + q[1] / lot.ring.length], [0, 0]);
  if (inRing(inside, lot.ring)) assert.ok(!nearestLots(campus.lots, inside, 10).some((x) => x.lot.id === lot.id));
});

test("distances and walking time", () => {
  assert.ok(Math.abs(distM([-83, 42], [-83, 42.001]) - 110.5) < 1);
  assert.equal(walkMin(10), 1); assert.equal(walkMin(600), 10);
});

test("live readings only for a camera lot linked to the same map lot", () => {
  const lots = [{ id: "235765763", source: "OpenStreetMap" }, { id: "osm-w68992669", source: "OpenStreetMap" }, { id: "custom-1", source: "manual" }];
  const now = 1e12;
  const feeds = [
    { id: "a", lotId: "way/235765763", camera: {}, reading: { free: 5, total: 20, at: now - 1000 } },
    { id: "b", lotId: "way/68992669", reading: { free: 3, total: 9, at: now } }, // no camera: not live
    { id: "c", lotId: "way/1", cameraLot: true, reading: { free: 1, total: 2, at: now } },
  ];
  const m = liveOnWorld(lots, feeds, now);
  assert.deepEqual([...m.keys()], ["235765763"]);
  assert.equal(m.get("235765763").free, 5); assert.equal(m.get("235765763").stale, false);
  assert.equal(liveOnWorld(lots, feeds, now + 3600e3).get("235765763").stale, true);
});

test("Park here distance and the directions point of a lot", async () => {
  const { distToLot, lotPoint } = await import("../../src/lib/world/worldHost.js");
  const ring = [[0, 0], [0.001, 0], [0.001, 0.001], [0, 0.001], [0, 0]];
  assert.equal(distToLot([0.0005, 0.0005], { ring }), 0); // inside the lot
  const d = distToLot([0.0005, 0.002], { ring }); // about 110 m north of its edge
  assert.ok(d > 100 && d < 120, String(d));
  assert.equal(distToLot([0, 0], {}), Infinity);
  assert.deepEqual(lotPoint({ pos: [-83.1, 42.3] }), { lat: 42.3, lon: -83.1 });
  const c = lotPoint({ ring });
  assert.ok(Math.abs(c.lat - 0.0005) < 1e-9 && Math.abs(c.lon - 0.0005) < 1e-9);
  assert.equal(lotPoint({}), null);
});

test("yellow building: heights as World draws campus buildings, and a slightly larger outline", async () => {
  const { campusBuildingHeights, growRing, distM } = await import("../../src/lib/world/worldHost.js");
  const h = campusBuildingHeights(campus.buildings);
  const of = (n) => h[campus.buildings.findIndex((b) => b[0] === n)];
  assert.equal(of("K Building King Library"), 14);
  assert.ok([8, 10, 12].includes(of("H Building")));
  assert.equal(h.length, campus.buildings.length);
  const ring = campus.buildings.find((b) => b[0] === "H Building")[1];
  const big = growRing(ring, 0.7);
  assert.ok(Math.abs(distM(ring[0], big[0]) - 0.7) < 0.05);
});

test("a building mapped inside a lot's outline lists that lot first (around it)", async () => {
  const { nearestLots } = await import("../../src/lib/world/worldHost.js");
  const sq = (x, y, s) => [[x, y], [x + s, y], [x + s, y + s], [x, y + s], [x, y]];
  const around = { id: "around", ring: sq(0, 0, 0.004) }; // a lot drawn around the building
  const next = { id: "next", ring: sq(0.005, 0, 0.002) };
  const at = [0.002, 0.002];
  assert.deepEqual(nearestLots([around, next], at, 4).map((x) => x.lot.id), ["next"]); // a tap on the lot itself
  const r = nearestLots([around, next], at, 4, { inside: true });
  assert.deepEqual(r.map((x) => x.lot.id), ["around", "next"]);
  assert.equal(r[0].d, 0);
});

test("search history: newest first, a repeat moves to the top, capped", async () => {
  const { addSearch } = await import("../../src/lib/world/worldHost.js");
  let h = [];
  h = addSearch(h, { label: "Powerhouse Gym", center: [-83.4785, 42.4905], zoom: 16, at: 1 });
  h = addSearch(h, { label: "Detroit", sub: "MI, United States", center: [-83.046, 42.331], at: 2 });
  h = addSearch(h, { label: "powerhouse gym", center: [-83.4786, 42.4905], at: 3 });
  assert.deepEqual(h.map((x) => x.label), ["powerhouse gym", "Detroit"]);
  assert.equal(addSearch(h, { label: "", center: [0, 0] }), h);
  assert.equal(addSearch(h, { label: "Nowhere", center: [NaN, 1] }), h);
  for (let i = 0; i < 20; i += 1) h = addSearch(h, { label: `Place ${i}`, center: [i, i] });
  assert.equal(h.length, 12);
  assert.equal(h[0].label, "Place 19");
});
