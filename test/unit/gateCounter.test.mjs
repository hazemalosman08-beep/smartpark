import test from "node:test";
import assert from "node:assert/strict";
import { createGateCounter, insideNow, makeGateLine, sideOf } from "../../src/lib/vision/gateCounter.js";

// A horizontal entrance line across the middle; the lot is below it (larger y).
const line = makeGateLine({ x: 20, y: 50 }, { x: 80, y: 50 }, { x: 50, y: 80 });
// A car box whose bottom middle is at (x, y).
const car = (key, x, y) => ({ key, x: x - 4, y: y - 6, w: 8, h: 6, state: "tracked" });

test("gate line: lot side and dead band", () => {
  assert.equal(sideOf(line, { x: 50, y: 70 }), line.inSide);
  assert.equal(sideOf(line, { x: 50, y: 30 }), -line.inSide);
  assert.equal(sideOf(line, { x: 50, y: 50.5 }), 0);
  assert.equal(makeGateLine({ x: 10, y: 10 }, { x: 11, y: 10 }, { x: 0, y: 50 }), null); // too short
  assert.equal(makeGateLine({ x: 10, y: 10 }, { x: 60, y: 10 }, { x: 30, y: 10 }), null); // side not clear
});

test("a car driving in, then out, counts once each way", () => {
  const g = createGateCounter(line);
  const path = [30, 40, 48, 50, 52, 60, 70];
  path.forEach((y, i) => g.update([car(1, 50, y)], i * 100));
  assert.deepEqual([g.in, g.out], [1, 0]);
  [...path].reverse().forEach((y, i) => g.update([car(1, 50, y)], 1000 + i * 100));
  assert.deepEqual([g.in, g.out], [1, 1]);
});

test("waiting on the line or wobbling inside the dead band does not count", () => {
  const g = createGateCounter(line);
  g.update([car(1, 50, 40)], 0);
  for (let i = 0; i < 20; i += 1) g.update([car(1, 50, 49.5 + (i % 2))], 100 + i * 100);
  g.update([car(1, 50, 40)], 3000);
  assert.deepEqual([g.in, g.out], [0, 0]);
});

test("passing beyond the end of the line does not count; several cars at once do", () => {
  const g = createGateCounter(line);
  g.update([car(1, 95, 40), car(2, 30, 40), car(3, 60, 60)], 0);
  g.update([car(1, 95, 60), car(2, 31, 60), car(3, 61, 40)], 200);
  assert.deepEqual([g.in, g.out], [1, 1]);
});

test("cars inside: start + in - out, kept within 0..spaces", () => {
  assert.equal(insideNow(10, 3, 1, 50), 12);
  assert.equal(insideNow(0, 0, 4, 50), 0);
  assert.equal(insideNow(49, 5, 0, 50), 50);
});
