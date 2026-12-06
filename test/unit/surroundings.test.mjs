import test from "node:test";
import assert from "node:assert/strict";
import { buildingsAround, fromCampus, toCampus, withSurroundings } from "../../src/lib/feedPlacement.js";

test("fromCampus undoes toCampus (turned, flipped, stretched)", () => {
  const pl = { pcx: 50, pcy: 40, cx: 120, cy: -30, angle: 0.7, sx: 1.3, sy: 0.8, flip: true };
  for (const p of [{ x: 0, y: 0 }, { x: 77, y: 12 }, { x: -5, y: 90 }]) {
    const q = fromCampus(toCampus(p, pl), pl);
    assert.ok(Math.hypot(q.x - p.x, q.y - p.y) < 1e-9);
  }
});

test("only buildings near the lot come into its guide", () => {
  const pl = { pcx: 0, pcy: 0, cx: 0, cy: 0, angle: 0, scale: 1 };
  const spaces = [{ poly: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 5 }, { x: 0, y: 5 }] }];
  const sq = (x, y) => [{ x, y }, { x: x + 10, y }, { x: x + 10, y: y + 10 }, { x, y: y + 10 }];
  const out = buildingsAround([{ id: "a", name: "Near", outer: sq(20, 0) }, { id: "b", name: "Far", outer: sq(500, 500) }, { id: "c", part: true, outer: sq(5, 5) }], spaces, pl);
  assert.deepEqual(out.map((b) => b.name), ["Near"]);
});

test("a real building replaces the hand-drawn one in the same place; the door stays", () => {
  const lot = { metersPerUnit: 1, footprints: [{ id: "building-main", points: [{ x: 0, y: 0 }, { x: 10, y: 0 }, { x: 10, y: 10 }, { x: 0, y: 10 }] }], buildings: [{ id: "main", name: "Mosque", x: 5, y: 0 }] };
  const real = [{ id: "osm-1", name: "Mosque", points: [{ x: -2, y: 0 }, { x: 12, y: 0 }, { x: 12, y: 14 }, { x: -2, y: 14 }] }, { id: "osm-2", name: "Library", points: [{ x: 50, y: 0 }, { x: 60, y: 0 }, { x: 60, y: 10 }, { x: 50, y: 10 }] }];
  const out = withSurroundings(lot, real);
  assert.deepEqual(out.footprints.map((f) => f.id), ["osm-1", "osm-2"]);
  assert.deepEqual(out.buildings.map((b) => b.name), ["Mosque", "Library"]);
});
