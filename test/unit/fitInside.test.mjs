import test from "node:test";
import assert from "node:assert/strict";
import { fitInsidePlacement, toCampus } from "../../src/lib/feedPlacement.js";

const inside = (p, poly) => { let r = false; for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) { const a = poly[i], b = poly[j]; if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) r = !r; } return r; };
const rect = (cx, cy, w, h, ang) => [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([u, v]) => ({ x: cx + (u * w / 2) * Math.cos(ang) - (v * h / 2) * Math.sin(ang), y: cy + (u * w / 2) * Math.sin(ang) + (v * h / 2) * Math.cos(ang) }));

test("a tilted outline in the photo is fitted inside a turned map lot", () => {
  const outline = rect(75, 50, 120, 60, 0.4); // drawn round a tilted lot in the picture
  const lot = rect(10, -20, 90, 45, -0.35); // the map lot, smaller and turned the other way
  const pl = fitInsidePlacement(outline, lot);
  const mapped = outline.map((q) => toCampus(q, pl));
  for (const q of mapped) assert.ok(inside({ x: q.x * 0.99 + 10 * 0.01, y: q.y * 0.99 - 20 * 0.01 }, lot), "corner inside the lot");
  assert.ok(pl.fit > 0.9, `covers the lot (${pl.fit})`);
});

test("staff turn and size go on top of the fit", () => {
  const outline = rect(50, 50, 80, 40, 0), lot = rect(0, 0, 80, 40, 0);
  const a = fitInsidePlacement(outline, lot), b = fitInsidePlacement(outline, lot, { tilt: 10, size: 0.5, dx: 3 });
  assert.ok(Math.abs(b.angle - a.angle - (10 * Math.PI) / 180) < 1e-9);
  assert.ok(Math.abs(b.scale - a.scale * 0.5) < 1e-9);
  assert.equal(b.cx, a.cx + 3);
});

test("of two turns that fit alike, the north-up one is chosen", () => {
  const outline = rect(50, 25, 100, 50, 0); // symmetric: 0 and 180 degrees fit the same
  const lot = rect(0, 0, 100, 50, -0.3);
  const pl = fitInsidePlacement(outline, lot);
  assert.ok(Math.abs(pl.angle + 0.3) < 0.05, `angle ${pl.angle}`);
});
