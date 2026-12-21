import test from "node:test";
import assert from "node:assert/strict";
import { lens } from "../../src/lib/finder.js";
import {
  repeatedPair,
  localFeatures,
  groundRay,
  matchPaint,
  fitCorners,
  alignmentSession,
  corrected,
  nearbyMap,
} from "../../src/lib/visualCalibration.js";
const pos = { x: 0, y: 8.5, accuracy: 4 },
  pose = { heading: 0, roll: 0, pitch: -14 },
  w = 180,
  h = 320;
const rows = [0, -2.5, 2.5].map((x) => [
  [x - 1.25, -2.5],
  [x + 1.25, -2.5],
  [x + 1.25, 2.5],
  [x - 1.25, 2.5],
]);
const layout = {
  geographic: true,
  rows,
  buildings: [
    [
      [3, 2],
      [6, 2],
      [6, -3],
      [3, -3],
    ],
  ],
};
const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, a + " vs " + b);
test("ground rays invert lens under rotation, pitch, roll and cover crop", () => {
  for (const p of [pose, { heading: 16, roll: 9, pitch: -31 }, { heading: -6, roll: -15, pitch: 1 }]) {
    const shape = lens(402, 879, pos, p, 9 / 16);
    const project = groundRay(402, 879, 9 / 16, p);
    for (const m of rows[0]) {
      const hit = project(shape.point(m));
      close(hit[0], m[0] - pos.x);
      close(hit[1], m[1] - pos.y);
    }
  }
  assert.equal(groundRay(w, h, w / h, pose)([90, 0]), null);
});
function paint(n) {
  const data = new Uint8ClampedArray(w * h * 4);
  // Two 10 cm markings running away from the observer.
  const a = (14 * Math.PI) / 180,
    f = 160 / Math.tan((33.5 * Math.PI) / 180);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const t = (160 - y - 0.5) / f;
      const d = 1.5 / (Math.sin(a) - t * Math.cos(a)),
        z = d * (Math.cos(a) + t * Math.sin(a)),
        right = ((x + 0.5 - 90) * d) / f;
      const white = z > 6 && z < 11 && Math.abs(Math.abs(right) - 1.25) < 0.06 && n > 0 && (n > 1 || right > 0);
      data.fill(white ? 222 : 48, 4 * (y * w + x), 4 * (y * w + x + 1));
    }
  return { width: w, height: h, data };
}
test("a two-stripe image corrects yaw without snapping to a neighboring space", () => {
  for (const error of [-11, 7, 14]) {
    const fix = matchPaint(paint(2), w / h, pos, { ...pose, heading: error }, layout);
    assert.equal(fix?.source, "paint");
    assert.ok(Math.abs(fix.yaw + error) < 2);
    assert.equal(corrected(pos, pose, fix).pos, pos);
  }
});
test("blank pavement, single stripe, bad GPS and ungeoreferenced demo refuse paint matching", () => {
  assert.equal(matchPaint(paint(0), w / h, pos, pose, layout), null);
  assert.equal(matchPaint(paint(1), w / h, pos, pose, layout), null);
  assert.equal(matchPaint(paint(2), w / h, { ...pos, accuracy: 14 }, pose, layout), null);
  assert.equal(matchPaint(paint(2), w / h, pos, pose, { ...layout, geographic: false }), null);
});
test("no image fallback or unstable observations create a correction", () => {
  const s = alignmentSession();
  const mark = { source: "paint", yaw: -8 };
  s.observe(mark, pos, 100);
  s.observe(null, pos, 700);
  s.observe(mark, pos, 1200);
  assert.equal(s.active(pos, 1250), null);
  s.observe({ ...mark, yaw: 7 }, pos, 1700);
  assert.equal(s.active(pos, 1720), null);
  s.observe({ ...mark, yaw: 8 }, pos, 2200);
  assert.equal(s.active(pos, 2260).yaw, 7.5);
  assert.equal(s.active(pos, 12300), null);
});
test("wall base and a stripe end can recover a displaced phone without moving the saved point", () => {
  const gps = { ...pos, x: -1.6, y: 9.1 };
  const sensor = { ...pose, heading: 10 };
  const mapper = lens(w, h, pos, pose, w / h);
  const unproject = groundRay(w, h, w / h, sensor);
  const points = localFeatures(layout, gps).points;
  const wall = points.find((f) => f.kind === "wall").p;
  assert.ok(nearbyMap(gps, sensor).selectable(wall));
  const fix = fitCorners(
    [wall, rows[0][0]].map((map) => ({ map, ray: unproject(mapper.point(map)) })),
    gps,
    sensor,
  );
  close(fix.yaw, -10);
  close(fix.x, pos.x);
  close(fix.y, pos.y);
  const shifted = corrected(gps, sensor, fix);
  close(shifted.pose.heading, 0);
  assert.equal(gps.x, -1.6);
  assert.equal(shifted.pos.accuracy, 4);
});
test("inconsistent scale, wrong turn, repeated points and remote matches are rejected", () => {
  const a = { ray: [0, -8.5], map: [0, 0] },
    b = { ray: [3, -8.5], map: [3, 0] };
  for (const pair of [
    [a, a],
    [a, { ...b, map: [8, 0] }],
    [a, { ...b, map: [-3, 0] }],
    [a, { ...b, ray: null }],
    [
      { ...a, map: [0, 20] },
      { ...b, map: [3, 20] },
    ],
  ])
    assert.equal(fitCorners(pair, pos, pose), null);
});
test("manual correction takes priority until movement, expiry or reset", () => {
  const s = alignmentSession(),
    saved = { source: "corners", x: 0, y: 8, yaw: 3 };
  s.remember(saved, pos, 0);
  s.observe({ source: "paint", yaw: -6 }, pos, 400);
  s.observe({ source: "paint", yaw: -7 }, pos, 900);
  assert.equal(s.active(pos, 1500), saved);
  assert.equal(s.active({ ...pos, x: 4 }, 2500), null);
  s.remember(saved, pos, 3000);
  assert.equal(s.active(pos, 33010), null);
  s.remember(saved, pos, 35000);
  s.clear();
  assert.equal(s.active(pos, 35001), null);
});

test("a plausible repeated pair must be checked against a distinct landmark", () => {
  const { points } = localFeatures(layout, pos);
  assert.ok(repeatedPair([{ map: rows[0][0] }, { map: rows[0][1] }], points));
  assert.equal(repeatedPair([{ map: rows[1][3] }, { map: [6, -3] }], points), false);
});
