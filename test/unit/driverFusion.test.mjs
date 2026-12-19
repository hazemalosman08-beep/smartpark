import { test } from "node:test";
import assert from "node:assert/strict";
import { createDriverFusion, turnRate, coast } from "../../src/lib/world/driverFusion.js";
import { startAssist, sealCars, openCars } from "../../src/lib/world/cameraAssist.js";

const p = (x, y = 0) => ({ x, y });
const bay = (id, x) => ({
  id,
  label: id,
  centroid: p(x, 5),
  poly: [p(x - 1, 3), p(x + 1, 3), p(x + 1, 7), p(x - 1, 7)],
});
const lot = { metersPerUnit: 1, lanes: [{ points: [p(0), p(12), p(12, 20)] }], stalls: [bay("A", 9), bay("B", 12)] };
const init = () => createDriverFusion(lot, ([x, y]) => p(x, y));
const fix = (t, x, y = 0, speed = 2, accuracy = 4) => ({
  timestamp: t,
  coords: { longitude: x, latitude: y, accuracy, speed, heading: null },
});
const sensor = (x, key = "moving", parked = false) => ({ key, point: p(x, parked ? 5 : 0), parked });

test("uses the gravity axis for yaw and rejects bad or missing sensors", () => {
  const e = {
    rotationRate: { alpha: 0, beta: 0, gamma: 42 },
    accelerationIncludingGravity: { x: 0, y: -9.81, z: 0 },
  };
  assert.equal(turnRate(e), 42);
  assert.equal(turnRate({}), null);
  assert.equal(turnRate({ ...e, accelerationIncludingGravity: p(0, 0) }), null);
});

test("route coasting is bounded, does not cross an unobserved turn or enter a bay", () => {
  const anchor = { point: p(10), timestamp: 0, course: 0, speed: 2 };
  const path = [p(0), p(12), p(12, 9), p(14, 9), p(16, 9)];
  assert.equal(coast(anchor, path, 1500, 1, 0), null);
  assert.equal(coast(anchor, path, 1500, 1, 70).point.y, 1);
  assert.equal(coast(anchor, path, 3100, 1, 70), null);
  assert.equal(coast({ ...anchor, speed: 8 }, path, 2000, 1, 70).point.y, 7);
  assert.equal(coast({ ...anchor, speed: 8 }, path, 2000, 1, 70).point.x, 12);
  assert.equal(coast({ ...anchor, point: p(12, 8), course: Math.PI / 2 }, path, 2000, 1, 0), null);
});

test("bad fixes pause following and out of order data cannot drag the phone back", () => {
  const f = init();
  assert.ok(f.gpsFix(fix(1000, 5), 1000));
  assert.equal(f.gpsFix(fix(900, 2), 1000), false);
  assert.equal(f.read(1000).match.point.x, 5);
  assert.equal(f.gpsFix(fix(2000, 4, 0, 2, 30), 2000), false);
  assert.equal(f.read(2000).match, null);
  assert.ok(f.gpsFix(fix(3000, 7), 3000));
  assert.equal(f.read(6500).match, null);
});

test("ambiguous neighbours, stale frames and a teleport do not establish a link", () => {
  const f = init();
  for (const [i, x] of [1, 5, 9].entries()) {
    const at = i * 2000;
    f.gpsFix(fix(at, x), at);
    f.frame({ at, cars: [sensor(x), sensor(x + 1, "other")] }, at);
    assert.equal(f.read(at).associated, null);
  }
  f.frame({ at: 3500, cars: [sensor(12)] }, 4500);
  assert.equal(f.read(4500).associated, null);
  const g = init();
  for (const [at, x] of [
    [0, 1],
    [2000, 5],
    [4000, 100],
  ]) {
    g.gpsFix(fix(at, x), at);
    g.frame({ at, cars: [sensor(x)] }, at);
    assert.equal(g.read(at).associated || null, at === 2000 ? "moving" : null);
  }
});

function parked({ cars = false, change = true, both = false, unknown = false, missingSpeed = false } = {}) {
  const f = init();
  for (let at = 0; at <= 12000; at += 1000) {
    const stop = at >= 5000;
    const x = Math.min(9, at / 500 + 1);
    f.gpsFix(fix(at, x, stop ? 5 : 0, missingSpeed ? null : stop ? 0 : 2), at);
    if (at % 2000 === 0) {
      const state = unknown ? "u" : !change || stop ? "o" : "f";
      f.frame(
        {
          at,
          spaces: [
            ["A", state],
            ["B", both ? state : "o"],
          ],
          cars: cars ? [sensor(x, "moving", stop)] : [],
        },
        at,
      );
    }
    if (at < 8500) assert.equal(f.read(at).candidate, null);
  }
  return f;
}
test("repeated occupied frames confirm a tracked vehicle independently of the planned destination", () => {
  const f = parked({ cars: true, change: false });
  assert.equal(f.read(12000).candidate.evidence, "track");
  assert.equal(f.read(12000).candidate.stall.id, "A");
  assert.equal(f.read(17000).candidate, null);
});
test("occupancy alone requires a new, unambiguous change and a reliable stop", () => {
  assert.equal(parked().read(12000).candidate.evidence, "change");
  assert.equal(parked({ change: false }).read(12000).candidate, null);
  assert.equal(parked({ missingSpeed: true }).read(12000).candidate, null);
  assert.equal(parked({ cars: true, unknown: true }).read(12000).candidate, null);
  const f = parked({ both: true });
  f.frame(
    {
      at: 13000,
      spaces: [
        ["A", "u"],
        ["B", "u"],
      ],
    },
    13000,
  );
  assert.equal(f.read(13000).candidate, null);
});
test("a car stopped in the aisle cannot claim a nearby space from prediction alone", () => {
  const f = init();
  for (let at = 0; at <= 10000; at += 1000) {
    f.gpsFix(fix(at, 9, 0, at < 2000 ? 2 : 0), at);
    f.frame({ at, spaces: [["A", at < 3000 ? "f" : "o"]] }, at);
    assert.equal(f.read(at, [p(0), p(9), p(9, 3), p(9, 5)]).candidate, null);
  }
});
test("only paired clients can open fresh frames for their lot, with no original IDs or static rows", async () => {
  const session = startAssist("f", 0);
  const car = {
    state: "confirmed",
    vehicle_id: "private ID",
    ground: p(3),
    motion: "moving",
    color: "red",
    trail: [1],
  };
  const feed = { id: "f", reading: { at: 2500 } };
  const tracks = [
    car,
    { ...car, state: "lost", vehicle_id: "lost" },
    { ...car, vehicle_id: "parked", motion: "parked" },
  ];
  const assist = await sealCars(session, feed, tracks);
  const r = { at: 2500, assist };
  const open = (code = session.code, id = "f", at = 3000) => openCars(code, id, r, at);
  const cars = await open();
  assert.equal(cars.length, 1);
  assert.deepEqual(Object.keys(cars[0]).sort(), ["key", "parked", "point"]);
  assert.doesNotMatch(JSON.stringify(cars), /private ID/);
  assert.equal(await open(startAssist("f").code), null);
  assert.equal(await open(session.code, "wrong"), null);
  assert.equal(await open(session.code, "f", 8000), null);
  assert.equal(await openCars(session.code, "f", { ...r, at: 2501 }, 3000), null);
  assert.equal(await sealCars(session, { id: "f", reading: { at: 900001 } }, tracks), null);
});
