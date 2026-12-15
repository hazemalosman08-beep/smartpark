import { test } from "node:test";
import assert from "node:assert/strict";
import { buildLot, makeRow } from "../../src/lib/vision/parkingLayout/lot.mjs";
import { combineSpaces, detectLayout, layoutToStalls } from "../../src/lib/vision/parkingLayoutAdapter.js";

// Two rows back to back in a 400 x 200 picture: spaces 20 px wide, 40 deep.
const lot = buildLot(400, 200, [makeRow([50, 60], [250, 60], 10, 40), makeRow([50, 100], [250, 100], 10, 40)]);
lot.rows[0].spaces[3].source = "inferred";

test("layoutToStalls: % of the picture, row letters, front edge away from the paired row", () => {
  const st = layoutToStalls(lot, ["A"]);
  assert.equal(st.length, 20);
  assert.deepEqual([...new Set(st.map((s) => s.row))], ["B", "C"]);
  assert.equal(st.filter((s) => s.inferred).length, 1);
  const s = st[0], mid = (p, q) => (p.y + q.y) / 2;
  // Row B (upper) faces up (its partner is below), row C faces down.
  assert.ok(mid(s.poly[0], s.poly[1]) < mid(s.poly[2], s.poly[3]));
  const c = st[10];
  assert.ok(mid(c.poly[0], c.poly[1]) > mid(c.poly[2], c.poly[3]));
  assert.equal(s.poly[0].x, 12.5); // 50 px of 400
});

test("combineSpaces: keeps the fuller set, fills its gaps only with spaces turned the same way", () => {
  const full = layoutToStalls(lot);
  const part = layoutToStalls(buildLot(400, 200, [makeRow([50, 60], [130, 60], 4, 40), makeRow([300, 60], [380, 60], 4, 40), makeRow([300, 150], [300, 190], 2, 40)]));
  const r = combineSpaces(part, full, 2);
  assert.equal(r.base, "b");
  assert.equal(r.added, 4); // the right-hand row; the overlapping and the turned ones are left out
  assert.equal(new Set(r.stalls.map((s) => s.id)).size, r.stalls.length);
});

test("detectLayout outside a browser runs directly, with the outline as its region", async () => {
  const W = 200, H = 100, data = new Uint8ClampedArray(W * H * 4).fill(120);
  const out = await detectLayout({ width: W, height: H, data }, [{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 100 }]);
  assert.equal(out.count, 0);
});
