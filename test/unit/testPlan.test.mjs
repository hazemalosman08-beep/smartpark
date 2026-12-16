import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { planFromWorldLot, testFeedFor } from "../../src/lib/world/testPlan.js";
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
