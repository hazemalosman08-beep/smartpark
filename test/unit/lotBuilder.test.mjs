import test from "node:test";
import assert from "node:assert/strict";
import { buildLot, MOSQUE_PRESET } from "../../src/lib/vision/lotBuilder.js";
import { buildLaneGraph, deriveLot, routeToStall } from "../../src/lib/vision/lot.js";

test("a hand-built lot has every space, lanes, an entrance and the building", () => {
  const cal = buildLot(MOSQUE_PRESET);
  assert.equal(cal.stalls.length, 41 + 41 + 24);
  assert.deepEqual([...new Set(cal.stalls.map((s) => s.row))], ["A", "B", "C"]);
  assert.equal(cal.stalls.filter((s) => s.kind === "accessible").length, 4);
  assert.ok(cal.entrance && cal.building && cal.building.name === "Mosque");
  assert.ok(cal.lanes.length >= 3 && cal.footprints.length === 1);
  for (const s of cal.stalls) for (const p of s.poly) assert.ok(p.x >= 0 && p.x <= 100 && p.y >= 0 && p.y <= 100);
});

test("every space can be driven to from the entrance", () => {
  const lot = deriveLot(buildLot({ counts: [10, 10, 8, 8, 5] }));
  const graph = buildLaneGraph(lot.lanes);
  for (const stall of lot.stalls) assert.ok(routeToStall(lot, graph, stall).length >= 2, `no route to ${stall.label}`);
});

test("sides flip; nothing to build without spaces", () => {
  const a = buildLot({ counts: [6], entranceSide: "left" }), b = buildLot({ counts: [6], entranceSide: "right" });
  assert.ok(a.entrance.x < 50 && b.entrance.x > 50);
  const top = buildLot({ counts: [6, 6], buildingSide: "top" });
  assert.ok(top.building.y < 50);
  assert.equal(buildLot({ counts: [0, ""] }), null);
});
