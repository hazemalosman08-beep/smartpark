import test from "node:test";
import assert from "node:assert/strict";
import { cameraFromGround, combineReads, createLedger, groundSeen, neighbours, matchByOutline, readSpaces, stallOutlines } from "../../src/lib/vision/parkedCars.js";

// A real pinhole camera: 9 m up at (0, -12), looking at (20, 15) on the ground, 4K, 90°.
function trueCamera() {
  const W = 3840, H = 2160, f = (W / 2) / Math.tan(Math.PI / 4), p = [0, -12, 9];
  const fw = norm([20 - p[0], 15 - p[1], -p[2]]), r = norm(cross(fw, [0, 0, 1])), u = cross(r, fw);
  return {
    W, H, p,
    project([x, y, z]) {
      const d = [x - p[0], y - p[1], z - p[2]], zc = dot(d, fw);
      return zc < 0.3 ? null : { x: W / 2 + (f * dot(d, r)) / zc, y: H / 2 - (f * dot(d, u)) / zc };
    },
  };
}

test("camera position and lens from 4 ground points reproduce the real camera, heights included", () => {
  const cam = trueCamera();
  const ground = [{ x: 5, y: 5 }, { x: 35, y: 5 }, { x: 35, y: 25 }, { x: 5, y: 25 }];
  const est = cameraFromGround(ground.map((g) => ({ ground: g, image: cam.project([g.x, g.y, 0]) })), { width: cam.W, height: cam.H });
  assert.ok(est);
  assert.ok(Math.abs(est.centre[2] - 9) < 0.05, `height ${est.centre[2]}`);
  assert.ok(Math.hypot(est.centre[0] - 0, est.centre[1] + 12) < 0.05);
  for (const q of [[10, 10, 1.6], [30, 20, 1.75], [20, 15, 0], [12, 22, 2]]) {
    const a = cam.project(q), b = est.project(q);
    assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < 1, `${q}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`);
  }
});

test("a camera looking away from the plan's origin still links (the origin is behind it)", () => {
  // 20 m up at (150, 70), looking at (150, 90): the plan's (0, 0) is behind and off to the side
  const W = 3840, H = 2160, f = (W / 2) / Math.tan(Math.PI / 3), p = [150, 70, 20];
  const fw = norm([0, 20, -20]), r = norm(cross(fw, [0, 0, 1])), u = cross(r, fw);
  const project = ([x, y, z]) => { const d = [x - p[0], y - p[1], z - p[2]], zc = dot(d, fw); return zc < 0.3 ? null : { x: W / 2 + (f * dot(d, r)) / zc, y: H / 2 - (f * dot(d, u)) / zc }; };
  const ground = [{ x: 140, y: 80 }, { x: 160, y: 80 }, { x: 165, y: 100 }, { x: 135, y: 100 }];
  const est = cameraFromGround(ground.map((g) => ({ ground: g, image: project([g.x, g.y, 0]) })), { width: W, height: H });
  assert.ok(est);
  assert.ok(Math.abs(est.centre[2] - 20) < 0.05, `height ${est.centre[2]}`);
  for (const q of [[150, 90, 0], [145, 85, 1.6]]) { const a = project(q), b = est.project(q); assert.ok(b && Math.hypot(a.x - b.x, a.y - b.y) < 1, `${q}: ${JSON.stringify(a)} vs ${JSON.stringify(b)}`); }
});

test("a car showing only its roof is matched to its own space, not the one in front", () => {
  const cam = trueCamera();
  const est = cameraFromGround([{ x: 5, y: 5 }, { x: 35, y: 5 }, { x: 35, y: 25 }, { x: 5, y: 25 }].map((g) => ({ ground: g, image: cam.project([g.x, g.y, 0]) })), { width: cam.W, height: cam.H });
  // two spaces in line from the camera: front (nearer) and back
  const front = { id: "front", center: { x: 14, y: 10 }, angle: Math.atan2(22, 14) };
  const back = { id: "back", center: { x: 14 + 5.4 * Math.cos(front.angle), y: 10 + 5.4 * Math.sin(front.angle) }, angle: front.angle };
  const outlines = stallOutlines(est, [front, back]);
  const ob = outlines.find((o) => o.id === "back").box;
  // the back car's box: only its top 40% is visible over the front car
  const roofOnly = { x: ob.x, y: ob.y, w: ob.w, h: ob.h * 0.4 };
  const hit = matchByOutline(outlines, [roofOnly]);
  assert.equal(hit.get("back")?.vehicle, roofOnly);
  assert.equal(hit.has("front"), false);
});

test("a space's ground hidden behind a found car is not called free", () => {
  const cam = trueCamera();
  const est = cameraFromGround([{ x: 5, y: 5 }, { x: 35, y: 5 }, { x: 35, y: 25 }, { x: 5, y: 25 }].map((g) => ({ ground: g, image: cam.project([g.x, g.y, 0]) })), { width: cam.W, height: cam.H });
  const a = Math.atan2(22, 14);
  const front = { id: "front", center: { x: 14, y: 10 }, angle: a };
  const back = { id: "back", center: { x: 14 + 5.4 * Math.cos(a), y: 10 + 5.4 * Math.sin(a) }, angle: a };
  assert.ok(groundSeen(est, back, [front]) < 0.6);
  assert.equal(groundSeen(est, back, []), 1);
  const outlines = stallOutlines(est, [front, back]);
  const { verdicts } = readSpaces(est, outlines, [outlines[0].box]);
  assert.equal(verdicts.get("front").verdict, "taken");
  assert.equal(verdicts.get("back").verdict, "unseen");
  // another camera with a clear view of the back space decides it
  const both = combineReads([verdicts, new Map([["back", { verdict: "free", weight: 1 }]])]);
  assert.equal(both.get("back").verdict, "free");
});

test("ledger: a parked car keeps its space while hidden; leaving frees it; unseen is unknown", () => {
  const L = createLedger({ freeMemoryMs: 60000 });
  L.observe(new Map([["a", { verdict: "free" }], ["b", { verdict: "free" }]]), 0);
  L.parked("a", 1000);
  L.observe(new Map([["a", { verdict: "unseen" }]]), 2000); // hidden behind a van
  let s = L.statuses(["a", "b", "c"], 3000);
  assert.equal(s.get("a").status, "occupied");
  assert.equal(s.get("b").status, "free");
  assert.equal(s.get("c").status, "unknown");
  // one look at empty ground is not enough to free a taken space; two are
  L.observe(new Map([["a", { verdict: "free" }]]), 4000);
  assert.equal(L.statuses(["a"], 4000).get("a").status, "occupied");
  L.observe(new Map([["a", { verdict: "free" }]]), 5000);
  assert.equal(L.statuses(["a"], 5000).get("a").status, "free");
  // a car lost from sight near b: b is no longer promised free
  L.lostNear(["b"], 6000);
  assert.equal(L.statuses(["b"], 6000).get("b").status, "unknown");
  // a free space not looked at for too long is unknown
  assert.equal(L.statuses(["a"], 5000 + 61000).get("a").status, "unknown");
  // leaving: not free until the empty ground is seen (the camera may have the wrong space)
  L.parked("c", 7000); L.left("c", 8000);
  assert.equal(L.statuses(["c"], 8000).get("c").status, "unknown");
  L.observe(new Map([["c", { verdict: "free" }]]), 9000);
  assert.equal(L.statuses(["c"], 9000).get("c").status, "free");
  // free ground that goes out of sight is no longer promised free
  L.observe(new Map([["c", { verdict: "unseen" }]]), 9500);
  assert.equal(L.statuses(["c"], 9500).get("c").status, "unknown");
  // parking: the spaces right next to it are no longer promised free (it may be one off)
  L.observe(new Map([["d", { verdict: "free" }], ["e", { verdict: "free" }]]), 10000);
  L.parked("d", 11000, neighbours([{ id: "d", center: { x: 0, y: 0 } }, { id: "e", center: { x: 2.6, y: 0 } }, { id: "f", center: { x: 9, y: 0 } }], "d"));
  const t = L.statuses(["d", "e"], 11000);
  assert.equal(t.get("d").status, "occupied");
  assert.equal(t.get("e").status, "unknown");
});

function norm(v) { const l = Math.hypot(...v); return v.map((x) => x / l); }
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function dot(a, b) { return a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; }

test("pavement check: bare asphalt looks empty, a car (colour or texture) does not; too little pavement: no check", async () => {
  const { pavementCheck } = await import("../../src/lib/vision/parkedCars.js");
  const w = 200, h = 100, data = new Uint8ClampedArray(w * h * 4);
  const px = (x, y, r, g, b) => { const i = (y * w + x) * 4; data[i] = r; data[i + 1] = g; data[i + 2] = b; data[i + 3] = 255; };
  // asphalt with a little noise everywhere
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const n = ((x * 7 + y * 13) % 9) - 4; px(x, y, 92 + n, 94 + n, 98 + n); }
  // a red car at x 120..140, and a grey car with window edges at x 160..180 (same colour as asphalt on average)
  for (let y = 40; y < 60; y++) for (let x = 120; x < 140; x++) px(x, y, 170, 30, 30);
  for (let y = 40; y < 60; y++) for (let x = 160; x < 180; x++) { const v = (x + y) % 4 < 2 ? 40 : 150; px(x, y, v, v + 2, v + 6); }
  // plan == picture here: 1 m = 1 px, z ignored
  const project = ([x, y]) => ({ x, y }), toPixel = (q) => q;
  const aisle = Array.from({ length: 20 }, (_, i) => ({ x: 10 + i * 5, y: 20 }));
  const empty = pavementCheck({ data, width: w, height: h }, { project, toPixel, aisle });
  assert.ok(empty);
  assert.equal(empty([60, 50, 0]), true);
  assert.equal(empty([130, 50, 0]), false);
  assert.equal(empty([170, 50, 0]), false);
  // an aisle point under a car's box is not learned from; with too few left there is no check
  assert.equal(pavementCheck({ data, width: w, height: h }, { project, toPixel, aisle: aisle.slice(0, 5) }), null);
});
