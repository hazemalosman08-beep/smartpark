import { test } from "node:test";
import assert from "node:assert/strict";
import { extendRows } from "../../src/lib/vision/rowExtend.js";

// 400 x 200 picture: grey pavement, one row of 14 spaces 20 px wide (dividers
// at x = 40, 60, ... 320, from y = 60 to 120), the divider at x = 260 hidden by a car.
const W = 400, H = 200, data = new Uint8ClampedArray(W * H * 4);
for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
  let v = 120 + ((x * 7 + y * 13) % 5);
  if (y >= 60 && y <= 120 && x >= 39 && x <= 321 && (x - 40 + 1) % 20 <= 2 && Math.abs(x - 260) > 3) v = 200;
  data.set([v, v, v, 255], 4 * (x + W * y));
}
const pct = (x, y) => ({ x: (x / W) * 100, y: (y / H) * 100 });
const space = (i) => ({ row: "A", index: i + 1, poly: [pct(40 + 20 * i, 60), pct(60 + 20 * i, 60), pct(60 + 20 * i, 120), pct(40 + 20 * i, 120)] });

test("extendRows walks a row out to where its paint ends, across one hidden divider", () => {
  const found = [3, 4, 5, 6, 7].map(space); // the middle of the row only
  const more = extendRows({ width: W, height: H, data }, found);
  assert.equal(found.length + more.length, 14);
  assert.equal(more.filter((s) => s.inferred).length, 2); // either side of the hidden divider
  assert.equal(new Set(more.map((s) => s.label)).size, more.length);
});

test("extendRows adds nothing outside the outline", () => {
  const found = [3, 4, 5, 6, 7].map(space);
  const mask = [pct(80, 0), pct(220, 0), pct(220, 200), pct(80, 200)];
  assert.equal(extendRows({ width: W, height: H, data }, found, { mask }).length, 2); // only 80-100 and 200-220 fit
});
