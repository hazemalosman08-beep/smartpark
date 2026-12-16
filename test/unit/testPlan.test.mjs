import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { phoneOnPlan, planFromWorldLot, testFeedFor } from "../../src/lib/world/testPlan.js";
import { buildLaneGraph, deriveLot, directionsFor, pathLength, routeToStall } from "../../src/lib/vision/lot.js";

// Orchard Ridge's lots as World draws them (space outlines only, no aisles).
const LOTS = JSON.parse(readFileSync(new URL("../fixtures/orchard-ridge-world-lots.json", import.meta.url)));

test("test mode: every Orchard Ridge lot gets a guide plan with all its spaces, routable from the entrance", () => {
  for (const l of LOTS) {
    const cal = planFromWorldLot(l);
    assert.ok(cal, l.name);
    assert.equal(cal.stalls.length, l.spaces.length, `${l.name}: every space kept`);
    const lot = deriveLot(cal);
    assert.equal(lot.scaleSource, "measured", `${l.name}: real size in metres`);
    // Spaces are about the size of real ones.
    const w = lot.stalls.map((s) => Math.hypot(s.poly[1].x - s.poly[0].x, s.poly[1].y - s.poly[0].y) * lot.metersPerUnit).sort((a, b) => a - b);
    const mid = w[Math.floor(w.length / 2)];
    assert.ok(mid > 2 && mid < 3.5, `${l.name}: space width ${mid.toFixed(2)} m`);
    const graph = buildLaneGraph(lot.lanes);
    let reached = 0;
    for (const st of lot.stalls) { const r = routeToStall(lot, graph, st); if (r.length > 2 && pathLength(r) * lot.metersPerUnit < 600) reached += 1; }
    assert.ok(reached / lot.stalls.length > 0.95, `${l.name}: ${reached}/${lot.stalls.length} spaces reachable`);
  }
});

test("test mode: the entrance is the lane end nearest the driver; the reading says every space is free", () => {
  const lot4 = LOTS.find((l) => l.name === "Lot 4");
  const [lon, lat] = lot4.pos;
  const a = planFromWorldLot(lot4, [lon - 0.003, lat]), b = planFromWorldLot(lot4, [lon + 0.003, lat]);
  assert.notDeepEqual(a.entrance, b.entrance);
  const f = testFeedFor(lot4, null, 1000);
  assert.equal(f.test, true);
  assert.deepEqual([f.reading.free, f.reading.total, f.reading.occupied], [196, 196, 0]);
  const lot = deriveLot(f.calibration), graph = buildLaneGraph(lot.lanes);
  const steps = directionsFor(routeToStall(lot, graph, lot.stalls[0]), lot.stalls[0], lot.metersPerUnit);
  assert.ok(steps.length >= 2);
  assert.equal(testFeedFor({ id: "x", spaces: [] }), null);
});

// A lot anywhere in the world, at any angle (e.g. a store lot found from the
// map, not Orchard Ridge): Lot 4's spaces turned and moved still get a guide.
test("test mode: a rotated lot elsewhere still gets a routable guide", () => {
  const lot4 = LOTS.find((l) => l.name === "Lot 4");
  const [cx, cy] = lot4.pos, to = [-83.4424, 42.5589];
  const k = Math.cos((cy * Math.PI) / 180), k2 = Math.cos((to[1] * Math.PI) / 180);
  for (const deg of [20, 35, 55, 80, 125]) {
    const a = (deg * Math.PI) / 180;
    const move = ([x, y]) => { const dx = (x - cx) * k, dy = y - cy; return [to[0] + (dx * Math.cos(a) - dy * Math.sin(a)) / k2, to[1] + dx * Math.sin(a) + dy * Math.cos(a)]; };
    const spaces = lot4.spaces.map((f) => ({ ...f, geometry: { ...f.geometry, coordinates: f.geometry.coordinates.map((r) => r.map(move)) } }));
    const l = { ...lot4, id: `osm-${deg}`, pos: to, spaces };
    const f = testFeedFor(l, [to[0], to[1] - 0.001], 1000);
    assert.ok(f, `${deg}°`);
    const lot = deriveLot(f.calibration), graph = buildLaneGraph(lot.lanes);
    assert.equal(lot.stalls.length, 196);
    let reached = 0;
    for (const st of lot.stalls) { const r = routeToStall(lot, graph, st); if (r.length > 2 && pathLength(r) * lot.metersPerUnit < 600) reached += 1; }
    assert.ok(reached / lot.stalls.length > 0.95, `${deg}°: ${reached}/196 reachable`);
  }
});

test("test mode: the guide is sent to a space well into the lot, not the one at the entrance", () => {
  for (const l of LOTS.filter((x) => x.spaces.length >= 60)) {
    const f = testFeedFor(l, null, 1000, () => 0.5);
    assert.ok(f.targetId, l.name);
    const lot = deriveLot(f.calibration), graph = buildLaneGraph(lot.lanes);
    const st = lot.stalls.find((s) => s.id === f.targetId);
    const m = pathLength(routeToStall(lot, graph, st)) * lot.metersPerUnit;
    assert.ok(m > 20, `${l.name}: ${m.toFixed(0)} m drive`);
    assert.ok(directionsFor(routeToStall(lot, graph, st), st, lot.metersPerUnit).length >= 2, l.name);
  }
});

test("test mode: the phone's GPS lands on the right place in the plan (route starts there)", () => {
  const lot4 = LOTS.find((l) => l.name === "Lot 4");
  const cal = planFromWorldLot(lot4), lot = deriveLot(cal);
  let worst = 0;
  for (const f of lot4.spaces.slice(0, 40)) {
    const ring = f.geometry.coordinates[0].slice(0, -1);
    const at = [ring.reduce((a, p) => a + p[0], 0) / ring.length, ring.reduce((a, p) => a + p[1], 0) / ring.length];
    const p = phoneOnPlan(cal, at);
    const st = lot.stalls.find((s) => s.id.endsWith(String(f.properties.id).replace(/[^A-Za-z0-9]/g, "").slice(-8)));
    worst = Math.max(worst, Math.hypot(p.x - st.centroid.x, p.y - st.centroid.y));
  }
  assert.ok(worst < 1, `space middles land within ${worst.toFixed(2)} m`);
  const [lon, lat] = lot4.pos;
  assert.equal(phoneOnPlan(cal, [lon + 0.01, lat]), null, "800 m away: not in the lot");
  const graph = buildLaneGraph(lot.lanes), mid = phoneOnPlan(cal, lot4.pos);
  assert.ok(routeToStall(lot, graph, lot.stalls[5], mid).length >= 2, "a route from inside the lot");
});

test("test mode on World's map: the route and the space are drawn back on the map", async () => {
  const { planToGeo, testRoute } = await import("../../src/lib/world/testPlan.js");
  const lot4 = LOTS.find((l) => l.name === "Lot 4");
  const f = testFeedFor(lot4, null, 1000, () => 0.5);
  const back = phoneOnPlan(f.calibration, planToGeo(f.calibration, { x: 30, y: 20 }));
  assert.ok(Math.hypot(back.x - 30, back.y - 20) < 0.01, "plan → map → plan");
  const r = testRoute(f.calibration, f.targetId, lot4.pos);
  assert.ok(r.fromPhone && r.line.length >= 2 && r.space.length === 5 && r.next?.text, JSON.stringify(r.next));
  // The space drawn on the map is where World has it (within a metre or two).
  const ring = lot4.spaces.find((s) => f.targetId.endsWith(String(s.properties.id).replace(/[^A-Za-z0-9]/g, "").slice(-8))).geometry.coordinates[0];
  const mid = (pts) => [pts.slice(0, -1).reduce((a, p) => a + p[0], 0) / (pts.length - 1), pts.slice(0, -1).reduce((a, p) => a + p[1], 0) / (pts.length - 1)];
  const [a, b] = [mid(r.space), mid(ring)];
  assert.ok(Math.hypot((a[0] - b[0]) * 81900, (a[1] - b[1]) * 111320) < 2);
});
