import test from "node:test";
import assert from "node:assert/strict";
import { createPoseGuard, createViewMemory, updateLock } from "../../src/lib/hybrid/spaceLock.js";
import { createLiveFusion } from "../../src/lib/hybrid/liveFusion.js";
import { createOccupancyEngine } from "../../src/lib/hybrid/occupancyEngine.js";
import { createTagRegistry } from "../../src/lib/hybrid/tags.js";
import { chooseSpace, createTrip } from "../../src/lib/hybrid/navigator.js";
import { mapToAerial, readingFrom } from "../../src/lib/campusFeeds.js";
import { createGateCounter } from "../../src/lib/vision/gateCounter.js";

const stalls = [
  {
    id: "a",
    x: 2,
    y: 1,
    poly: [
      { x: 0, y: 0 },
      { x: 4, y: 0 },
      { x: 4, y: 2 },
      { x: 0, y: 2 },
    ],
  },
];
const fingerprint = { color: [1, ...Array(15).fill(0)], size: [4.7, 1.85, 1.45] };
const opts = { by: "one", from: { x: 0, y: 0 }, destination: { x: 0, y: 0 }, minArriveFree: 0 };
function parked() {
  const e = createOccupancyEngine({ spaces: stalls, tags: createTagRegistry() });
  const t = e.gateEntry({ at: 0, fingerprint });
  e.trackedPark({ at: 40, spaceId: "a", tagId: t.id });
  return e;
}
const empty = (e, at, extra = {}) => e.cameraReading({ spaceId: "a", at, occupied: false, ...extra });

test("a hidden car cannot be offered even after two hours of decay or count reconciliation", () => {
  const e = parked();
  e.setInside(0);
  e.reconcile(5000);
  for (const t of [5000, 7200, 7201]) empty(e, t, { visible: false });
  assert.equal(e.space("a", 7201).verifiedAt, 40);
  assert.equal(e.space("a", 7201).locked, true);
  assert.equal(e.zoneSummary(7201)[0].expectedFree, 0);
  assert.equal(e.hold("a", "one", 7400, 7201), false);
  assert.equal(chooseSpace(e, stalls, { ...opts, now: 7201 }).kind, "none");
});
test("matching exit prioritizes a check and a replacement cancels vacancy", () => {
  const e = parked();
  assert.equal(e.gateExit({ at: 600, fingerprint }).sure, true);
  assert.equal(e.space("a", 600).checking, true);
  assert.equal(e.verifyRequests().get("a").weight, 10);
  empty(e, 603);
  assert.equal(e.space("a", 603).locked, true);
  e.cameraReading({ spaceId: "a", at: 604, occupied: true });
  assert.equal(e.space("a", 604).checking, false);
  empty(e, 605);
  assert.equal(e.space("a", 605).locked, true);
  empty(e, 607);
  assert.equal(e.space("a", 607).locked, true);
  empty(e, 609);
  assert.equal(e.stateOf("a", 609), "verified-available");
});
test("similar exit, stale frames and uncertain vacancy never open a locked space", () => {
  const e = parked();
  e.gateEntry({ at: 60, fingerprint });
  assert.equal(e.gateExit({ at: 300, fingerprint }).sure, false);
  assert.equal(e.space("a", 300).checking, false);
  empty(e, 310);
  empty(e, 309);
  empty(e, 310);
  empty(e, 310.8);
  empty(e, 311, { visible: false });
  empty(e, 312);
  empty(e, 314, { conf: 0.35 });
  empty(e, 316);
  empty(e, 364);
  assert.equal(e.space("a", 364).locked, true);
  empty(e, 365);
  assert.equal(e.space("a", 365).locked, true);
  empty(e, 366);
  assert.equal(e.space("a", 366).locked, false);
  assert.equal(e.space("a", 366).tagId, null);
});
test("a driver already en route reroutes when a locked bay looks likely free after an exit", () => {
  const e = createOccupancyEngine({ spaces: stalls, tags: createTagRegistry() });
  empty(e, 5);
  const trip = createTrip(e, stalls, opts);
  assert.equal(trip.start(6).kind, "space");
  const t = e.gateEntry({ at: 8, fingerprint });
  e.trackedPark({ spaceId: "a", at: 30, tagId: t.id });
  e.gateExit({ at: 96, fingerprint });
  const r = trip.step(97);
  assert.equal(r.rerouted, true);
  assert.equal(r.kind, "none");
});
test("phone feed cannot reuse a clear frame from before the camera turned away", () => {
  const live = createLiveFusion();
  function send(at, value) {
    live.update("lot", stalls, { now: at, reading: { at, spaces: [["a", value]] } });
  }
  send(1000, "o");
  send(3000, "f");
  send(5000, "u");
  send(4000, "f");
  send(7000, "f");
  assert.equal(live.arriveChance("lot", "a", 5, 7000), 0);
  send(9000, "f");
  assert.equal(live.arriveChance("lot", "a", 5, 9000), 0);
  send(11000, "f");
  assert.ok(live.goodEnough("lot", "a", 5, 11000));
});
test("staff hides a parked bay while away and requires positive visual evidence to release it", () => {
  const mem = createViewMemory();
  const positive = new Set(["a"]);
  const read = (at, status, params = {}) => mem.apply(stalls, new Map([["a", { status }]]), at, params).get("a");
  assert.equal(read(500, "occupied", { parked: positive }).status, "occupied");
  assert.equal(read(2000, "free", { away: true, clear: positive }).locked, true);
  assert.equal(read(3000, "free", { unseen: positive, clear: positive }).locked, true);
  mem.matchedExit("a", 4000);
  assert.equal(read(5000, "free").checking, true);
  assert.equal(read(6000, "free").locked, true);
  assert.equal(read(7000, "free", { clear: positive }).locked, true);
  assert.equal(read(7000, "free", { clear: positive }).locked, true);
  assert.equal(read(8500, "free", { clear: positive }).status, "free");
});
test("overlapping camera polygons cannot turn a locked bay green in the driver feed", () => {
  const pair = [...stalls, { ...stalls[0], id: "b" }];
  for (const order of [pair, [...pair].reverse()]) {
    const projected = mapToAerial(
      { stalls },
      { stalls: order },
      { H: [1, 0, 0, 0, 1, 0, 0, 0, 1] },
      new Map([
        ["a", { status: "unknown", locked: true }],
        ["b", { status: "free" }],
      ]),
    );
    assert.deepEqual(readingFrom({ stalls }, projected).spaces, [["a", "u"]]);
  }
});
test("remapping a polygon does not carry a previous lock to another space", () => {
  const mem = createViewMemory();
  mem.apply(stalls, new Map(), 1000, { parked: new Set(["a"]) });
  const moved = [{ ...stalls[0], poly: stalls[0].poly.map((p) => ({ ...p, x: p.x + 10 })) }];
  assert.equal(mem.apply(moved, new Map([["a", { status: "free" }]]), 2000).get("a").status, "free");
  assert.equal(updateLock(null, "exit", 4000), null);
});
test("changing camera views never creates a synthetic gate crossing", () => {
  const counter = createGateCounter({ a: { x: 0, y: 50 }, b: { x: 100, y: 50 }, inSide: 1 });
  const frame = (y, t) => counter.update([{ key: "1", x: 20, y, w: 5, h: 5 }], t);
  frame(10, 1000);
  frame(70, 2000);
  assert.equal(counter.in + counter.out, 1);
  counter.forgetTracks();
  assert.deepEqual(frame(10, 3000).events, []);
  assert.equal(counter.in + counter.out, 1);
});

test("reported PTZ movement hides the view until the mapped preset is stable", () => {
  const away = createPoseGuard();
  assert.equal(away({}, 0), false);
  const home = { pan: 20, tilt: 2, zoom: 1 };
  assert.equal(away(home, 100), true);
  assert.equal(away(home, 1200), false);
  for (const property of ["pan", "tilt", "zoom"]) assert.equal(away({ ...home, [property]: 90 }, 1400), true);
  assert.equal(away(home, 1800), true);
  assert.equal(away({}, 2900), true);
  assert.equal(away(home, 3100), true);
  assert.equal(away(home, 4200), false);
});
