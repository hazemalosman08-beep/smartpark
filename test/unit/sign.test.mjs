import test from "node:test";
import assert from "node:assert/strict";
import { arrowFor, createSignHold, signGroups, signLines } from "../../src/lib/hybrid/sign.js";

test("arrowFor: ahead, right, left", () => {
  assert.equal(arrowFor(0), "↑");
  assert.equal(arrowFor(Math.PI / 2), "→");
  assert.equal(arrowFor(-Math.PI / 2), "←");
});

test("signGroups: at most 4 areas, nearest first, left/right of the entrance", () => {
  // entrance at the top (y = 0), driving down the screen (into = +y): the driver's right is screen-left
  const zones = [];
  for (const x of [-40, -20, 20, 40]) for (const y of [10, 30, 50, 70]) zones.push({ id: `${x},${y}`, x, y });
  const g = signGroups(zones, { x: 0, y: 0 }, { x: 0, y: 1 });
  assert.equal(g.length, 4);
  assert.deepEqual(g.map((x) => x.id), ["A", "B", "C", "D"]);
  assert.ok(g[0].depth <= g[3].depth);
  const all = new Set(g.flatMap((x) => [...x.zoneIds]));
  assert.equal(all.size, zones.length);
  const right = g.find((x) => x.x < 0), left = g.find((x) => x.x > 0);
  assert.ok(["↗", "→", "↘"].includes(right.arrow), right.arrow);
  assert.ok(["↖", "←", "↙"].includes(left.arrow), left.arrow);
});

test("signLines: cars driving in are taken off; FULL instead of 0", () => {
  const groups = [{ id: "A", label: "Area A", arrow: "←", zoneIds: new Set(["a"]) }, { id: "B", label: "Area B", arrow: "→", zoneIds: new Set(["b"]) }];
  const summary = [
    { zone: "a", spaces: 50, expectedFree: 10, verifiedFree: 8, likelyFree: 2, unknown: 0 },
    { zone: "b", spaces: 50, expectedFree: 1, verifiedFree: 1, likelyFree: 0, unknown: 0 },
  ];
  // parked = 40 + 49 = 89; inside 100 -> 11 cars driving, spread 10:1 over 11 free
  const l = signLines(summary, groups, { inside: 100 });
  assert.equal(l.driving, 11);
  assert.equal(l.rows[0].forYou, 0);
  assert.equal(l.rows[1].full, true);
  assert.equal(l.full, true);
  const calm = signLines(summary, groups, { inside: 89 });
  assert.equal(calm.rows[0].forYou, 10);
  assert.equal(calm.rows[1].forYou, 1);
  assert.equal(calm.total, 11);
});

test("createSignHold: numbers change at most every holdSec, FULL at once", () => {
  const hold = createSignHold(5);
  const mk = (n) => ({ rows: [{ id: "A", forYou: n, full: n < 1 }], total: n, full: n < 1 });
  assert.equal(hold(mk(10), 0).rows[0].forYou, 10);
  assert.equal(hold(mk(8), 2).rows[0].forYou, 10);
  assert.equal(hold(mk(8), 6).rows[0].forYou, 8);
  assert.equal(hold(mk(0), 7).rows[0].full, true);
});
