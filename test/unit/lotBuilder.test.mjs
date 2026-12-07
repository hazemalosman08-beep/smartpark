import test from "node:test";
import assert from "node:assert/strict";
import { buildLot, MOSQUE_PRESET, planToMetres } from "../../src/lib/vision/lotBuilder.js";
import { buildLaneGraph, deriveLot, normalizeCalibration, pathLength, routeToStall } from "../../src/lib/vision/lot.js";

test("a hand-built lot has every space, lanes, an entrance and the building", () => {
  const cal = buildLot(MOSQUE_PRESET);
  assert.equal(cal.stalls.length, 41 + 41 + 25 + 6 * 29);
  assert.deepEqual([...new Set(cal.stalls.map((s) => s.row))], ["A", "B", "C", "D", "E", "F", "G", "H", "I"]);
  assert.equal(cal.stalls.filter((s) => s.kind === "accessible").length, 4);
  assert.ok(cal.entrance && cal.building && cal.building.name === "Mosque");
  assert.ok(cal.lanes.length >= 3 && cal.footprints.length === 3); // mosque, west and north buildings
  assert.deepEqual(cal.buildings.map((b) => b.name), ["West building", "North building"]);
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

test("a stretched row reaches as far as the longest row of its section", () => {
  const cal = buildLot({ sections: [{ counts: [40, 20], stretch: true }] });
  const right = (row) => Math.max(...cal.stalls.filter((s) => s.row === row).flatMap((s) => s.poly.map((p) => p.x)));
  assert.ok(Math.abs(right("A") - right("B")) < 0.5);
  const plain = buildLot({ counts: [40, 20] });
  const r2 = (row) => Math.max(...plain.stalls.filter((s) => s.row === row).flatMap((s) => s.poly.map((p) => p.x)));
  assert.ok(r2("B") < r2("A") - 10);
});

test("every space of every section can be driven to", () => {
  const lot = deriveLot(buildLot(MOSQUE_PRESET));
  const graph = buildLaneGraph(lot.lanes);
  for (const stall of lot.stalls) assert.ok(routeToStall(lot, graph, stall).length >= 2, `no route to ${stall.label}`);
});

test("buildings: the door is on the main building's side facing the spaces; % turns back into metres", () => {
  for (const entranceSide of ["left", "right"]) for (const buildingSide of ["bottom", "top"]) {
    const cal = buildLot({ ...MOSQUE_PRESET, entranceSide, buildingSide });
    const hb = cal.handBuilt;
    // The mosque's top edge (y 37.7 m), between its corners.
    assert.ok(Math.abs(hb.doorAt.y - 37.7) < 0.01 && hb.doorAt.x > 29 && hb.doorAt.x < 51, JSON.stringify(hb.doorAt));
    const back = planToMetres(cal.building, hb.frame);
    assert.ok(Math.hypot(back.x - hb.doorAt.x, back.y - hb.doorAt.y) < 1e-6);
    // Every building fits on the plan.
    for (const f of cal.footprints) for (const q of f.points) assert.ok(q.x >= 0 && q.x <= 100 && q.y >= 0 && q.y <= 100);
  }
});

test("a door moved by hand stays; accessible spaces follow it", () => {
  const cal = buildLot({ ...MOSQUE_PRESET, door: { x: 82.4, y: 70 } });
  assert.deepEqual(cal.handBuilt.door, { x: 82.4, y: 70 });
  const acc = cal.stalls.filter((s) => s.kind === "accessible").map((s) => planToMetres(s.centroid || { x: s.poly.reduce((t, p) => t + p.x, 0) / 4, y: s.poly.reduce((t, p) => t + p.y, 0) / 4 }, cal.handBuilt.frame));
  for (const a of acc) assert.ok(a.x > 60, `accessible space at x ${a.x} is far from the moved door`);
});

test("staff can add entrances: each one routes into the lot", () => {
  const one = buildLot({ counts: [10, 10] });
  const at = one.handBuilt.entranceAt;
  const far = { x: one.handBuilt.frame.minX + one.handBuilt.frame.W - 2, y: at.y };
  const cal = buildLot({ counts: [10, 10], entrances: [at, far] });
  assert.equal(cal.entrances.length, 2);
  assert.deepEqual(cal.handBuilt.entrances, [at, far]);
  const lot = deriveLot(normalizeCalibration(cal));
  assert.equal(lot.entrances.length, 2);
  assert.deepEqual(lot.entrance, lot.entrances[0]);
  const graph = buildLaneGraph(lot.lanes);
  const stall = lot.stalls[lot.stalls.length - 1];
  const a = pathLength(routeToStall(lot, graph, stall, lot.entrances[0]));
  const b = pathLength(routeToStall(lot, graph, stall, lot.entrances[1]));
  assert.ok(a > 0 && b > 0 && Math.abs(a - b) > 1, `different routes (${a}, ${b})`);
  // Without entrances: one, as before.
  assert.equal(deriveLot(normalizeCalibration(one)).entrances.length, 1);
});
