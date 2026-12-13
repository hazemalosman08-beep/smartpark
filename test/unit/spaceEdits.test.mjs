import test from "node:test";
import assert from "node:assert/strict";
import { addSpaceAt, removeRowAt, removeSpaceAt } from "../../src/lib/vision/spaceEdits.js";

const sp = (row, index, x, y, w = 4, d = 8) => ({ id: `${row}${index}`, row, index, label: `${row}${index}`, poly: [{ x, y }, { x: x + w, y }, { x: x + w, y: y + d }, { x, y: y + d }] });
const lot = [sp("A", 1, 10, 10), sp("A", 2, 14, 10), sp("A", 3, 18, 10), sp("B", 1, 10, 40), sp("B", 2, 14, 40)];

test("remove a space: only the tapped one goes", () => {
  const r = removeSpaceAt(lot, { x: 15, y: 12 });
  assert.deepEqual(r.stalls.map((s) => s.id), ["A1", "A3", "B1", "B2"]);
  assert.equal(removeSpaceAt(lot, { x: 50, y: 50 }), null);
});

test("remove a row: every space with the tapped space's row letter", () => {
  const r = removeRowAt(lot, { x: 11, y: 41 });
  assert.deepEqual(r.stalls.map((s) => s.id), ["A1", "A2", "A3"]);
  assert.match(r.note, /row B \(2 spaces\)/);
});

test("add a space: shaped like the nearest one, centred on the tap, next number in its row", () => {
  const r = addSpaceAt(lot, { x: 24, y: 14 });
  const added = r.stalls.at(-1);
  assert.equal(added.label, "A4");
  assert.equal(added.auto, false);
  const xs = added.poly.map((p) => p.x), ys = added.poly.map((p) => p.y);
  assert.ok(Math.abs(Math.max(...xs) - Math.min(...xs) - 4) < 1e-6 && Math.abs(Math.max(...ys) - Math.min(...ys) - 8) < 1e-6);
  assert.ok(Math.abs((Math.max(...xs) + Math.min(...xs)) / 2 - 24) < 1e-6);
});

test("add a space: not on top of another, and works on an empty picture", () => {
  assert.equal(addSpaceAt(lot, { x: 12, y: 12 }), null);
  assert.equal(addSpaceAt(lot, { x: 16, y: 12.5 }), null);
  const r = addSpaceAt([], { x: 50, y: 50 });
  assert.equal(r.stalls.length, 1);
});
