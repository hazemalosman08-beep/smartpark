import test from "node:test";
import assert from "node:assert/strict";
import { inPolygon, layoutLot, layoutToCalibration, STALL_W, STALL_D } from "../../src/lib/vision/autoLayout.js";
import { estimatedFeedId, estimatedFeeds } from "../../src/lib/estimatedLots.js";
import { autoToPlacement, toCampus } from "../../src/lib/feedPlacement.js";
import { deriveLot } from "../../src/lib/vision/lot.js";

const rect = (w, h, x = 0, y = 0) => [{ x, y }, { x: x + w, y }, { x: x + w, y: y + h }, { x, y: y + h }];
const rot = (pts, a) => pts.map((p) => ({ x: p.x * Math.cos(a) - p.y * Math.sin(a), y: p.x * Math.sin(a) + p.y * Math.cos(a) }));
const overlaps = (a, b) => { // centres closer than a space's width = overlapping
  const ca = { x: a.reduce((s, p) => s + p.x, 0) / 4, y: a.reduce((s, p) => s + p.y, 0) / 4 };
  const cb = { x: b.reduce((s, p) => s + p.x, 0) / 4, y: b.reduce((s, p) => s + p.y, 0) / 4 };
  return Math.hypot(ca.x - cb.x, ca.y - cb.y) < STALL_W - 0.05;
};

test("a 60 x 40 m lot gets two double rows of standard spaces, all inside and not overlapping", () => {
  const outer = rect(60, 40);
  const L = layoutLot({ outer });
  assert.equal(new Set(L.stalls.map((s) => s.row)).size, 4);
  assert.ok(L.stalls.length >= 80 && L.stalls.length <= 92, String(L.stalls.length));
  for (const s of L.stalls) for (const p of s.poly) assert.ok(inPolygon(p, outer));
  for (let i = 0; i < L.stalls.length; i += 1) for (let j = i + 1; j < L.stalls.length; j += 1) assert.ok(!overlaps(L.stalls[i].poly, L.stalls[j].poly));
  const s = L.stalls[0].poly;
  assert.ok(Math.abs(Math.hypot(s[1].x - s[0].x, s[1].y - s[0].y) - STALL_W) < 0.02);
  assert.ok(Math.abs(Math.hypot(s[3].x - s[0].x, s[3].y - s[0].y) - STALL_D) < 0.02);
});

test("rows follow a turned lot, and ids are stable (check-ins depend on them)", () => {
  const a = layoutLot({ outer: rot(rect(60, 40), 0.5) });
  const b = layoutLot({ outer: rot(rect(60, 40), 0.5) });
  assert.deepEqual(a.stalls.map((s) => s.id), b.stalls.map((s) => s.id));
  assert.ok(a.stalls.length >= 80);
  assert.ok(Math.abs(Math.sin(a.angle - 0.5)) < 0.05);
});

test("no space on a building or on a mapped drive aisle", () => {
  const outer = rect(60, 40);
  const building = { outer: rect(20, 20, 20, 10) };
  const aisle = [{ x: -5, y: 20 }, { x: 65, y: 20 }];
  const L = layoutLot({ outer }, { buildings: [building], aisles: [aisle] });
  for (const s of L.stalls) {
    const c = { x: s.poly.reduce((t, p) => t + p.x, 0) / 4, y: s.poly.reduce((t, p) => t + p.y, 0) / 4 };
    assert.ok(!inPolygon(c, building.outer));
    assert.ok(Math.abs(c.y - 20) >= STALL_D / 2 + 1.9, `space at y ${c.y} sits on the aisle`);
  }
});

test("spaces mapped one by one are used as they are", () => {
  const outer = rect(30, 20);
  const spaces = [0, 1, 2, 3].map((i) => ({ outer: rect(2.5, 5, 2 + i * 2.5, 2) }));
  const L = layoutLot({ outer }, { spaces });
  assert.equal(L.source, "mapped spaces");
  assert.equal(L.stalls.length, 4);
});

test("too small or no outline: nothing", () => {
  assert.equal(layoutLot({ outer: rect(4, 4) }), null);
  assert.equal(layoutLot({ outer: [] }), null);
});

test("the calibration puts every space back where it was laid out on the map", () => {
  const outer = rot(rect(50, 36, 100, -40), -0.3);
  const L = layoutLot({ outer });
  const { calibration, placement } = layoutToCalibration(L);
  const lot = deriveLot(calibration);
  const pl = { ...placement, cx: placement.centre.x, cy: placement.centre.y, scale: placement.mpu, sx: placement.mpu, sy: placement.mpu };
  lot.stalls.forEach((st, i) => st.poly.forEach((p, k) => {
    const m = toCampus(p, pl), want = L.stalls[i].poly[k];
    assert.ok(Math.hypot(m.x - want.x, m.y - want.y) < 0.05);
  }));
});

test("estimated feeds: surface lots not already covered, placed right through lat/lon", () => {
  const bounds = { minlat: 42.49, maxlat: 42.51, minlon: -83.41, maxlon: -83.39 };
  const osm = {
    bounds, buildings: [], roads: [],
    parking: [
      { id: "way/1", outer: rect(60, 40), kind: "surface" },
      { id: "way/2", outer: rect(60, 40, 200, 0), kind: "surface" },
      { id: "way/3", outer: rect(60, 40, 400, 0), kind: "multi-storey" },
      { id: "way/4", outer: rect(60, 40, 600, 0), kind: "surface", access: "private" },
    ],
  };
  const feeds = estimatedFeeds(osm, new Set(["way/2"]), "Test place");
  assert.deepEqual(feeds.map((f) => f.lotId), ["way/1"]);
  const f = feeds[0];
  assert.equal(f.id, estimatedFeedId("way/1"));
  assert.match(f.id, /^[a-z0-9-]{3,60}$/); // the check-in server's feed id rule
  assert.ok(f.estimated && !f.camera && f.reading.total === f.calibration.stalls.length && f.reading.unknown === f.reading.total);
  const pl = autoToPlacement(f.auto, bounds);
  const lot = deriveLot(f.calibration);
  const c = toCampus(lot.stalls[0].centroid, pl);
  assert.ok(inPolygon(c, osm.parking[0].outer));
});
