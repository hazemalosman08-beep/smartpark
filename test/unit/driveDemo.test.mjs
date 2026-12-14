import test from "node:test";
import assert from "node:assert/strict";
import { makeLot } from "../../src/lib/hybrid/sim/lotGen.js";
import { along, pathLength, planArrivals } from "../../src/lib/hybrid/sim/driveDemo.js";

// A 100-space lot where only two spaces are free: one by the door and one by the entrance.
function setup({ engineKnows = true } = {}) {
  const lot = makeLot(100);
  const dest = lot.dests[0];
  const byDoor = lot.spaces.slice().sort((a, b) => Math.hypot(a.x - dest.x, a.y - dest.y) - Math.hypot(b.x - dest.x, b.y - dest.y));
  const nearDoor = byDoor[0], far = byDoor[byDoor.length - 1];
  const spaces = lot.spaces.map((s) => {
    const isFree = s === nearDoor || s === far;
    return { occ: !isFree, state: isFree && engineKnows ? "verified-available" : "verified-occupied" };
  });
  return { lot, snap: { spaces }, nearDoor, far };
}

test("app goes straight to the free space nearest the door; cruising ends there too but drives further", () => {
  const { lot, snap, nearDoor } = setup();
  const r = planArrivals(lot, snap);
  assert.equal(r.app.space.id, nearDoor.id);
  assert.equal(r.none.space.id, nearDoor.id);
  assert.ok(r.app.seconds <= r.none.seconds);
  // paths start at the gate and end in the space
  assert.deepEqual(r.app.path[0], { x: lot.gates[0].x, y: lot.gates[0].y });
  const end = along(r.app.path, pathLength(r.app.path));
  assert.ok(Math.hypot(end.x - nearDoor.x, end.y - nearDoor.y) < 1e-6 && end.done);
});

test("paths only move along lanes (no diagonal shortcuts through parked cars)", () => {
  const { lot, snap } = setup();
  const r = planArrivals(lot, snap);
  for (const p of [r.app, r.none]) for (let i = 1; i < p.path.length; i += 1) {
    const a = p.path[i - 1], b = p.path[i];
    assert.ok(Math.abs(a.x - b.x) < 1e-6 || Math.abs(a.y - b.y) < 1e-6, `segment ${i} is diagonal`);
  }
});

test("a space the engine wrongly thinks free sends the app car on to the next one", () => {
  const { lot, snap, nearDoor } = setup();
  const wrong = lot.spaces.find((s) => s.zone === nearDoor.zone && s !== nearDoor);
  snap.spaces[lot.spaces.indexOf(wrong)].state = "verified-available"; // taken in truth
  const r = planArrivals(lot, snap);
  assert.ok(r.app.space.id === nearDoor.id || r.app.events.some((e) => /just taken/.test(e.text)));
  assert.ok(!snap.spaces[lot.spaces.indexOf(r.app.space)].occ);
});
