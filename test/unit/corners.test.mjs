import test from "node:test";
import assert from "node:assert/strict";
import { autoToPlacement, placementFromCorners, placementToAuto, toCampus } from "../../src/lib/feedPlacement.js";

const near = (p, q) => Math.hypot(p.x - q.x, p.y - q.y) < 1e-6;

test("two taps put the plan's top corners exactly there, at the right scale, the rest below the line", () => {
  for (const [a, b] of [[{ x: 10, y: 20 }, { x: 70, y: 20 }], [{ x: -5, y: 3 }, { x: 30, y: -40 }], [{ x: 0, y: 0 }, { x: -50, y: 10 }]]) {
    const W = 150, H = 100;
    const pl = placementFromCorners(a, b, W, H);
    assert.ok(near(toCampus({ x: 0, y: 0 }, pl), a));
    assert.ok(near(toCampus({ x: W, y: 0 }, pl), b));
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    const bl = toCampus({ x: 0, y: H }, pl);
    assert.ok(Math.abs(Math.hypot(bl.x - a.x, bl.y - a.y) - (len * H) / W) < 1e-6); // shape kept
    // Below = to the right of the a->b line in map coordinates (y south).
    const cross = (b.x - a.x) * (bl.y - a.y) - (b.y - a.y) * (bl.x - a.x);
    assert.ok(cross > 0);
  }
});

test("saved as lat/lon and read back on another map of the place: the same corners", () => {
  const bounds = { minlat: 42.35, maxlat: 42.36, minlon: -83.08, maxlon: -83.06 };
  const pl = placementFromCorners({ x: 12, y: -30 }, { x: 80, y: -12 }, 150, 100);
  const back = autoToPlacement(placementToAuto(pl, bounds), bounds);
  assert.ok(near(toCampus({ x: 0, y: 0 }, back), { x: 12, y: -30 }));
  assert.ok(near(toCampus({ x: 150, y: 0 }, back), { x: 80, y: -12 }));
});

test("taps on the same spot: no placement", () => {
  assert.equal(placementFromCorners({ x: 1, y: 1 }, { x: 1.1, y: 1 }, 150, 100), null);
});
