import { test } from "node:test";
import assert from "node:assert/strict";
import { autoRows, buildInShape, shapePlanToMetres } from "../../src/lib/vision/lotBuilder.js";
import { inPolygon } from "../../src/lib/vision/autoLayout.js";

// An L-shaped lot turned 25°, 80 x 50 m with a 30 x 25 m corner missing, and a building below it.
const a = (25 * Math.PI) / 180, c = Math.cos(a), s = Math.sin(a);
const R = (x, y) => ({ x: x * c - y * s + 100, y: x * s + y * c + 50 });
const outer = [R(0, 0), R(80, 0), R(80, 25), R(50, 25), R(50, 50), R(0, 50)];
const shape = { outer, buildings: [{ name: "Library", outer: [R(10, 55), R(40, 55), R(40, 70), R(10, 70)] }] };
const mid = (st) => ({ x: st.poly.reduce((t, q) => t + q.x, 0) / 4, y: st.poly.reduce((t, q) => t + q.y, 0) / 4 });

test("buildInShape: every space lies inside the lot's outline, rows along its long side", () => {
  const cal = buildInShape({ shape });
  assert.ok(cal.stalls.length > 80, `${cal.stalls.length} spaces`);
  for (const st of cal.stalls) for (const q of st.poly) assert.ok(inPolygon(shapePlanToMetres(q, cal.handBuilt), outer), `${st.label} corner outside`);
  assert.ok(Math.abs((cal.handBuilt.angle * 180) / Math.PI - 25) < 1);
  assert.equal(cal.building.name, "Library");
  assert.equal(cal.stalls.filter((st) => st.kind === "accessible").length, 2);
  assert.ok(cal.handBuilt.onMap && Number.isFinite(cal.handBuilt.onMap.mpu));
});

test("buildInShape: staff steer it (turn, sizes, rows moved, stretched, deleted)", () => {
  const base = buildInShape({ shape });
  const turned = buildInShape({ shape, turn: 90 });
  assert.ok(Math.abs((turned.handBuilt.angle * 180) / Math.PI - 115) < 1);
  assert.ok(buildInShape({ shape, width: 3 }).stalls.length < base.stalls.length);
  const rows = autoRows({ shape });
  assert.equal(rows.reduce((t, r) => t + r.n, 0), base.stalls.length);
  assert.equal(base.handBuilt.outside, 0);
  // One row 3 spaces longer, one deleted, one moved far out of the lot.
  const [a, b, c2, ...rest] = rows;
  const edited = buildInShape({ shape, rows: [{ ...a, n: a.n + 3 }, { ...c2, v: c2.v + 500 }, ...rest] });
  assert.equal(edited.stalls.length, base.stalls.length + 3 - b.n);
  assert.ok(edited.handBuilt.outside >= c2.n);
  assert.deepEqual(edited.handBuilt.inShape.rows.map((r) => r.id), [a, c2, ...rest].map((r) => r.id));
  assert.equal(buildInShape({ shape: { outer: outer.slice(0, 2) } }), null);
});
