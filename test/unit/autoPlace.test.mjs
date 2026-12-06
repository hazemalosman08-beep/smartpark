import test from "node:test";
import assert from "node:assert/strict";
import { buildLot, MOSQUE_PRESET } from "../../src/lib/vision/lotBuilder.js";
import { deriveLot } from "../../src/lib/vision/lot.js";
import { autoPlaceHand, fitsPlace, autoToPlacement, handMetresPerUnit, orientedRect, placementToAuto, toCampus } from "../../src/lib/feedPlacement.js";

// A map made from the plan itself, turned 33° and moved: the plan's two
// parts become two parking areas (a little bigger than the spaces, as
// mapped lots are), its buildings become map buildings.
function fakeMap(plan, mpu, truth) {
  const groups = new Map();
  for (const s of plan.stalls) {
    const sec = s.section ?? (s.label?.match(/^[A-Z]+/)?.[0] <= "C" ? 0 : 1);
    groups.set(sec, [...(groups.get(sec) || []), ...s.poly]);
  }
  const box = (pts, pad) => {
    const r = orientedRect(pts);
    const c = Math.cos(r.angle), s = Math.sin(r.angle), L = r.long / 2 + pad, W = r.short / 2 + pad;
    return [[-L, -W], [L, -W], [L, W], [-L, W]].map(([u, v]) => ({ x: r.cx + u * c - v * s, y: r.cy + u * s + v * c }));
  };
  const parking = [...groups.values()].map((pts, i) => ({ id: `way/${i + 1}`, outer: box(pts, 6 / mpu).map((p) => toCampus(p, truth)) }));
  const buildings = plan.footprints.map((f, i) => ({ id: `way/b${i}`, outer: f.points.map((p) => toCampus(p, truth)) }));
  return { parking, buildings };
}

for (const [deg, flip] of [[33, false], [200, true], [-90, false]]) test(`a hand-built lot finds itself on the map, at real size (${deg}°${flip ? ", mirrored" : ""})`, () => {
  const cal = buildLot(MOSQUE_PRESET);
  const plan = deriveLot(cal);
  const mpu = handMetresPerUnit(cal);
  assert.ok(mpu > 0);
  const pts = plan.stalls.map((s) => s.poly).flat();
  const pc = { x: pts.reduce((t, p) => t + p.x, 0) / pts.length, y: pts.reduce((t, p) => t + p.y, 0) / pts.length };
  const truth = { pcx: pc.x, pcy: pc.y, cx: 140, cy: -60, angle: (deg * Math.PI) / 180, flip, scale: mpu, sx: mpu, sy: mpu };
  const map = fakeMap(plan, mpu, truth);
  // other lots and buildings nearby, to be ignored
  map.parking.push({ id: "way/99", outer: [{ x: -300, y: 200 }, { x: -200, y: 200 }, { x: -200, y: 260 }, { x: -300, y: 260 }] });
  const r = autoPlaceHand(plan, mpu, map.parking, map.buildings);
  assert.ok(r, "placed");
  assert.ok(r.fit > 0.95, `fit ${r.fit}`);
  assert.ok(r.buildingFit > 0.9, `buildings ${r.buildingFit}`);
  assert.ok(fitsPlace(r));
  assert.deepEqual([...r.lotIds].sort(), ["way/1", "way/2"]);
  // every space within 1.5 m of where it really is
  let worst = 0;
  for (const s of plan.stalls) {
    const a = toCampus(s.front, r.placement), b = toCampus(s.front, truth);
    worst = Math.max(worst, Math.hypot(a.x - b.x, a.y - b.y));
  }
  assert.ok(worst < 1.5, `worst ${worst.toFixed(2)} m`);
});

test("the placement is saved by latitude/longitude, so any later map of the place agrees", () => {
  const b1 = { minlat: 42.48, maxlat: 42.49, minlon: -83.40, maxlon: -83.38 };
  const b2 = { minlat: 42.47, maxlat: 42.495, minlon: -83.41, maxlon: -83.37 };
  const pl = { pcx: 50, pcy: 50, cx: 30, cy: -20, angle: 0.4, flip: true, scale: 0.7, sx: 0.7, sy: 0.7 };
  const auto = placementToAuto(pl, b1);
  const p1 = autoToPlacement(auto, b1);
  assert.ok(Math.abs(p1.cx - 30) < 0.01 && Math.abs(p1.cy + 20) < 0.01 && p1.flip === true);
  // the same spot on a map loaded around another centre
  const p2 = autoToPlacement(auto, b2);
  const lat0b = (b2.minlat + b2.maxlat) / 2, lat0a = (b1.minlat + b1.maxlat) / 2;
  assert.ok(Math.abs(p2.cy - (p1.cy + (lat0b - lat0a) * 110540)) < 0.5);
  // staff nudges on top
  const p3 = autoToPlacement(auto, b1, { rot: 1, flip: true, dx: 3, size: 1.1 });
  assert.ok(Math.abs(p3.cx - 33) < 0.01 && p3.flip === false && Math.abs(p3.angle - (0.4 + Math.PI / 2)) < 1e-9 && Math.abs(p3.sx - 0.77) < 1e-9);
});

test("a big lot somewhere else is not taken for this lot (its buildings don't match)", () => {
  const cal = buildLot(MOSQUE_PRESET);
  const plan = deriveLot(cal);
  const mpu = handMetresPerUnit(cal);
  // one huge open lot with a building far off to the side
  const parking = [{ id: "way/big", outer: [{ x: -200, y: -150 }, { x: 200, y: -150 }, { x: 200, y: 150 }, { x: -200, y: 150 }] }];
  const buildings = [{ id: "way/b", outer: [{ x: 300, y: 0 }, { x: 340, y: 0 }, { x: 340, y: 40 }, { x: 300, y: 40 }] }];
  const r = autoPlaceHand(plan, mpu, parking, buildings);
  assert.ok(r && r.fit > 0.9, "its spaces fit the big lot");
  assert.equal(fitsPlace(r), false);
});
