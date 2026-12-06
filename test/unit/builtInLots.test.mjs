import test from "node:test";
import assert from "node:assert/strict";
import { builtInLots, builtInsFor } from "../../src/lib/builtInLots.js";

test("the mosque lot ships with the app, on the mosque's two mapped lots", () => {
  const [m] = builtInLots();
  assert.equal(m.calibration.stalls.length, 281);
  assert.deepEqual(m.lotIds, ["way/461598271", "way/963072837"]);
  assert.ok(Math.abs(m.auto.lat - 42.4995) < 0.001 && Math.abs(m.auto.lon + 83.4) < 0.001);
  assert.equal(builtInsFor([]).length, 1);
  // a lot saved for the same map lots (an edited copy) takes its place
  assert.equal(builtInsFor([{ handBuilt: true, lotId: "way/963072837" }]).length, 0);
  assert.equal(builtInsFor([{ handBuilt: true, lotId: "way/1" }]).length, 1);
});
