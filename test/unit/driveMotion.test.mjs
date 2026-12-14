import test from "node:test";
import assert from "node:assert/strict";
import { nextTurn, poseAt, smoothPath, speedProfile, timeAt } from "../../src/lib/hybrid/sim/driveMotion.js";

const L = [{ x: 0, y: 0 }, { x: 40, y: 0 }, { x: 40, y: 30 }];

test("smoothPath rounds the corner within the radius and keeps the ends", () => {
  const p = smoothPath(L, { radius: 5 });
  assert.deepEqual(p[0], { x: 0, y: 0 });
  assert.deepEqual(p[p.length - 1], { x: 40, y: 30 });
  // no point cuts the corner by more than the arc allows
  for (const q of p) assert.ok(q.x <= 40 + 1e-9 && q.y >= -1e-9);
  // the arc's middle point is about r(1 - 1/sqrt2) from the corner's sides
  const mid = p.reduce((b, q) => (Math.hypot(q.x - 40, q.y) < Math.hypot(b.x - 40, b.y) ? q : b));
  assert.ok(Math.abs(Math.hypot(mid.x - 40, mid.y) - 5 * (Math.SQRT2 - 1)) < 0.2);
});

test("speedProfile: slower in the bend, stops at the end, heading turns smoothly", () => {
  const prof = speedProfile(smoothPath(L, { radius: 5 }), { vMax: 4, aLat: 1.2 });
  const iBend = prof.s.findIndex((d) => d > 36.5);
  assert.ok(prof.v[iBend] < 3.2, `bend speed ${prof.v[iBend]}`);
  assert.equal(prof.v[prof.v.length - 1], 0);
  assert.ok(prof.duration > 70 / 4 && prof.duration < 70 / 4 + 12);
  let maxJump = 0;
  for (let t = 0.05; t < prof.duration; t += 1 / 30) {
    const a = poseAt(prof, t - 1 / 30), b = poseAt(prof, t);
    maxJump = Math.max(maxJump, Math.abs(Math.atan2(Math.sin(b.heading - a.heading), Math.cos(b.heading - a.heading))));
  }
  assert.ok(maxJump < 0.06, `heading jumps ${maxJump} rad in one frame`);
  assert.ok(Math.abs(poseAt(prof, timeAt(prof, 20)).s - 20) < 0.3);
});

test("nextTurn: left/right in a y-down frame, the last turn is flagged", () => {
  assert.deepEqual(nextTurn(L, 10), { dir: "right", in: 30, last: true });
  const Z = [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: -10 }, { x: 20, y: -10 }];
  assert.equal(nextTurn(Z, 0).dir, "left");
  assert.equal(nextTurn(Z, 12).dir, "right");
  assert.equal(nextTurn(Z, 25), null);
});
