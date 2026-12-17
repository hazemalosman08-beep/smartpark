// World's scan worker (public/smartpark-world-v3/scan.worker.js) runs the
// delivered SmartPark detector v3.5 with its screening step, balanced mode,
// inferred spaces off by default, and World's { result, preview } reply.
import { test } from "node:test";
import assert from "node:assert/strict";

const W = 340, H = 160;
function paintedRow() {
  const data = new Uint8ClampedArray(W * H * 4);
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const ink = x >= 49 && x <= 291 && y >= 61 && y <= 100 && Math.abs(x - 50 - 20 * Math.round((x - 50) / 20)) <= 1;
    const g = ink ? 230 : 129;
    data.set([g, g, g, 255], (y * W + x) * 4);
  }
  return { width: W, height: H, data };
}
const OK = { widthPx: 20, commercialUse: true, analysisAllowed: true, attribution: "Generated test", bounds: [0, 0, 0.000425, 0.0002], allowEstimates: true };

let reply;
globalThis.self = { postMessage: (m) => { reply = m; } };
await import("../../public/smartpark-world-v3/scan.worker.js");
const send = (image, options) => { reply = null; self.onmessage({ data: { image, options } }); return reply; };

test("a painted row: 12 draft spaces, screened, unknown occupancy, v3.5", () => {
  const { result, error } = send(paintedRow(), OK);
  assert.equal(error, undefined);
  assert.equal(result.detector, "smartpark-v3.5");
  assert.equal(result.spaces.length, 12);
  assert.equal(result.screening.checked, true);
  assert.equal(result.screening.hold, false);
  assert.equal(result.reviewRequired, true);
  assert.ok(result.spaces.every((s) => s.status === "unknown" && s.source !== "inferred"));
  assert.equal(result.geojson.features.length, 12);
});

test("no rights or no credit: refused, nothing returned", () => {
  assert.ok(send(paintedRow(), { ...OK, commercialUse: undefined }).error);
  assert.ok(send(paintedRow(), { ...OK, attribution: "" }).error);
});

test("an unregistered upload stays in pixels", () => {
  const { result } = send(paintedRow(), { ...OK, bounds: undefined });
  assert.equal(result.units, "pixels");
  assert.equal(result.geojson, null);
  assert.ok(result.spaces.length > 0);
});

test("blank pavement: an empty draft, not an error", () => {
  const img = paintedRow();
  for (let i = 0; i < img.data.length; i += 4) img.data.set([129, 129, 129, 255], i);
  const { result, error } = send(img, OK);
  assert.equal(error, undefined);
  assert.equal(result.spaces.length, 0);
});
