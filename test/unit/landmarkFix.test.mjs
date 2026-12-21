import test from "node:test";
import assert from "node:assert/strict";
import { aim, angle, radians as R } from "../../src/lib/finder.js";
import {
  fitSights,
  relativeReading,
  referenceHeading,
  sightMap,
  differentDirection,
} from "../../src/lib/landmarkFix.js";
import { alignmentSession, corrected } from "../../src/lib/visualCalibration.js";
import { classify } from "../../scripts/sight-sim.mjs";

const gps = { x: 4, y: 11, accuracy: 8 };
const marks = [
  [-3, 1],
  [1, 2],
  [8, 4],
  [7, 11],
  [-1, 11],
];
const inputs = marks.map((map) => {
  const [x, y] = [map[0] - 1, map[1] - 8],
    h = Math.atan2(x, -y) / R;
  return {
    map,
    heading: angle(h + 12),
    relative: angle(h + 174),
    pitch: -Math.atan2(1.5, Math.hypot(x, y)) / R + 1,
  };
});
function check(f) {
  assert.equal(f?.source, "sights");
  assert.ok(Math.hypot(f.x - 1, f.y - 8) < 0.12);
  assert.ok(Math.abs(f.yaw + 12) < 0.5);
  assert.ok(Math.abs(f.tilt + 1) < 0.4);
}
test("bearing resection recovers position and cancels compass bias through north", () => {
  const f = fitSights(inputs, gps);
  check(f);
  const view = { heading: 35, relative: -166, pitch: -10 };
  const res = corrected(gps, view, f);
  assert.ok(Math.abs(res.pose.heading - 20) < 0.5);
  assert.ok(Math.abs(res.pose.pitch + 11) < 0.4);
  assert.equal(res.pos.visuallyLocated, true);
  assert.equal(gps.x, 4);
  assert.equal(view.heading, 35);
  assert.equal(res.pos.accuracy, 8);
  check(
    fitSights(
      inputs.map(({ heading, pitch, map }) => ({ heading, pitch, map })),
      gps,
    ),
  );
});
test("one bad correspondence can be withheld when four agree", () => {
  const bad = inputs.slice();
  bad[2] = { ...bad[2], map: [5, 4] };
  const f = fitSights(bad, gps);
  check(f);
  assert.equal(f.omitted, 2);
});
test("incomplete, repeated, shallow, incoherent and distant matches fail closed", () => {
  const invalid = [
    [],
    inputs.slice(0, 2),
    [...inputs, inputs[0]],
    inputs.map((p) => ({ ...p, heading: 0, relative: null })),
    [...inputs.slice(1), inputs[1]],
  ];
  for (const p of invalid) assert.equal(fitSights(p, gps), null);
  for (const change of [{ map: [Infinity, 7] }, { map: [58, 3] }, { pitch: 0 }, { heading: NaN }, { pitch: -80 }])
    assert.equal(fitSights([{ ...inputs[0], ...change }, ...inputs.slice(1)], gps), null);
  assert.equal(fitSights(inputs, { ...gps, accuracy: 19 }), null);
  assert.equal(fitSights(inputs, { x: 15, y: 13, accuracy: 2 }), null);
});
test("relative motion requires a recent relative orientation, ignores the iOS magnetic heading", () => {
  const e = {
    type: "deviceorientation",
    absolute: false,
    alpha: 45,
    beta: 80,
    gamma: 0,
    webkitCompassHeading: 96,
  };
  assert.equal(relativeReading(e), -45);
  assert.equal(relativeReading({ ...e, absolute: true }), null);
  assert.equal(relativeReading({ ...e, alpha: null }), null);
  const f = fitSights(inputs, gps);
  assert.equal(referenceHeading({ heading: 10 }, f), null);
  assert.equal(referenceHeading({ heading: 10, relative: 94 }, f), null);
  assert.equal(corrected(gps, { heading: 10 }, f).pos, gps);
});
test("GPS suppression only changes for a valid sight solution, still suppressing at 3 metres", () => {
  assert.equal(aim({ x: 0, y: 6, accuracy: 9 }, { heading: 0 }).near, true);
  assert.equal(aim({ x: 0, y: 6, accuracy: 9, visuallyLocated: true }, { heading: 0 }).near, false);
  assert.equal(aim({ x: 0, y: 2, accuracy: 9, visuallyLocated: true }, { heading: 0 }).near, true);
});
test("visual alignment is transient, can't be replaced by stripes, expires on movement", () => {
  const session = alignmentSession(),
    f = fitSights(inputs, gps);
  session.remember(f, gps, 0);
  session.observe({ source: "paint", yaw: 10 }, gps, 100);
  session.observe({ source: "paint", yaw: 10 }, gps, 500);
  assert.equal(session.active(gps, 2100), f);
  assert.equal(session.active({ ...gps, x: gps.x + 2.6 }, 2200), null);
  session.remember(f, gps, 3100);
  assert.equal(session.active(gps, 33101), null);
});
test("only selectable ground marks and separated directions enter the sweep", () => {
  const m = sightMap(gps, { heading: 90 });
  assert.deepEqual(m.map([4, 11]), [180, 207]);
  assert.equal(m.selectable([10, 11]), true);
  assert.equal(m.selectable([36, 11]), false);
  assert.equal(differentDirection([{ heading: -179 }], { heading: 177 }), false);
  assert.equal(differentDirection([{ heading: -170 }], { heading: 170 }), true);
});
test("grading excludes opposite rows, aisle gaps, second neighbours and wraparound", () => {
  const stalls = Array.from({ length: 8 }, (_, i) => {
    const x = (i % 4) * 3,
      y = 6 * Math.floor(i / 4);
    return {
      row: i < 4 ? "A" : "B",
      poly: [
        { x, y },
        { x: x + 2.8, y },
        { x: x + 2.8, y: y + 5 },
        { x, y: y + 5 },
      ],
    };
  });
  const grade = (x, y) => classify({ stalls }, stalls[0], x, y);
  assert.equal(grade(1, 2), "exact");
  assert.equal(grade(3.5, 2), "adjacent");
  for (const [x, y] of [
    [2.9, 2],
    [6.5, 2],
    [10, 2],
    [1, 7],
    [0.2, 5.4],
  ])
    assert.equal(grade(x, y), "outside");
});
