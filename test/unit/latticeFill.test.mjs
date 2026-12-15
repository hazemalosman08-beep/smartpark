import test from "node:test";
import assert from "node:assert/strict";
import { fillLotAuto, refineTemplate, labelNew, templatesFrom } from "../../src/lib/vision/latticeFill.js";

// A synthetic aerial lot, turned 20 degrees: 3 back-to-back pairs of rows,
// spaces 18 px wide and 36 px deep, faint 1 px lines (8 levels over the
// pavement) and noise of about the same size.
const ANG = (-20 * Math.PI) / 180, P = 18, D = 36, AISLE = 50, PER_ROW = 24;
const u = { x: Math.cos(ANG), y: Math.sin(ANG) }, v = { x: -Math.sin(ANG), y: Math.cos(ANG) };
const O = { x: 60, y: 260 };
const at = (s, d) => ({ x: O.x + s * u.x + d * v.x, y: O.y + s * u.y + d * v.y });
const pairStarts = [0, 2 * D + AISLE, 2 * (2 * D + AISLE)];

function lot() {
  const width = 700, height = 520, data = new Uint8ClampedArray(width * height * 4);
  let seed = 7;
  const rnd = () => ((seed = (seed * 1103515245 + 12345) >>> 0) / 4294967296);
  for (let i = 0; i < width * height; i += 1) { const g = 120 + (rnd() - 0.5) * 16; data.set([g, g, g, 255], i * 4); }
  const plot = (p) => {
    const x = Math.round(p.x), y = Math.round(p.y);
    if (x < 0 || y < 0 || x >= width || y >= height) return;
    const i = (y * width + x) * 4;
    data[i] += 8; data[i + 1] += 8; data[i + 2] += 8;
  };
  for (const d0 of pairStarts) {
    for (let k = 0; k <= PER_ROW; k += 1) for (let d = 0; d <= 2 * D; d += 0.5) plot(at(k * P, d0 + d)); // dividers across the pair
    for (let s = 0; s <= PER_ROW * P; s += 0.5) plot(at(s, d0 + D)); // the back line
  }
  return { data, width, height };
}
const pct = (p, w, h) => ({ x: (p.x / w) * 100, y: (p.y / h) * 100 });

test("fills a faint, turned lot from one space, even from a slightly wrong one", () => {
  const img = lot();
  const { width: w, height: h } = img;
  // The template: the 5th space of the first row, a bit narrow and turned 2 degrees.
  const a2 = ANG + (2 * Math.PI) / 180, uu = { x: Math.cos(a2), y: Math.sin(a2) };
  const fl = at(4 * P + 1, 0);
  const poly = [fl, { x: fl.x + uu.x * P * 0.9, y: fl.y + uu.y * P * 0.9 }, { x: fl.x + uu.x * P * 0.9 + v.x * D * 0.6, y: fl.y + uu.y * P * 0.9 + v.y * D * 0.6 }, { x: fl.x + v.x * D * 0.6, y: fl.y + v.y * D * 0.6 }].map((p) => pct(p, w, h));
  const tpl = { poly, row: "A", index: 5 };
  const ref = refineTemplate(img, tpl);
  assert.ok(ref.strength > 0);
  // The corrected width is within 1.5 px of the real one.
  const [a, b] = ref.template.poly.map((p) => ({ x: (p.x / 100) * w, y: (p.y / 100) * h }));
  assert.ok(Math.abs(Math.hypot(b.x - a.x, b.y - a.y) - P) < 1.5, `width ${Math.hypot(b.x - a.x, b.y - a.y)}`);
  const lotOutline = [at(-5, -10), at(PER_ROW * P + 5, -10), at(PER_ROW * P + 5, pairStarts[2] + 2 * D + 10), at(-5, pairStarts[2] + 2 * D + 10)].map((p) => pct(p, w, h));
  const r = fillLotAuto(img, [tpl], { mask: lotOutline });
  const real = pairStarts.length * 2 * PER_ROW; // 144
  assert.ok(r.stalls.length >= real * 0.8, `found ${r.stalls.length} of ${real}`);
  assert.ok(r.stalls.length <= real * 1.05, `found ${r.stalls.length} of ${real}`);
  // Every space sits on a real one: its centre within a third of a space of a real centre.
  const centres = [];
  for (const d0 of pairStarts) for (const half of [0, D]) for (let k = 0; k < PER_ROW; k += 1) centres.push(at(k * P + P / 2, d0 + half + D / 2));
  for (const s of r.stalls) {
    const c = s.poly.reduce((acc, p) => ({ x: acc.x + ((p.x / 100) * w) / 4, y: acc.y + ((p.y / 100) * h) / 4 }), { x: 0, y: 0 });
    const near = Math.min(...centres.map((q) => Math.hypot(q.x - c.x, q.y - c.y)));
    assert.ok(near < P / 3, `space off by ${near.toFixed(1)} px`);
  }
});

test("nothing is placed outside the outline", () => {
  const img = lot();
  const { width: w, height: h } = img;
  const fl = at(4 * P, 0);
  const poly = [fl, at(5 * P, 0), at(5 * P, D), at(4 * P, D)].map((p) => pct(p, w, h));
  // Only the first pair of rows is inside the outline.
  const outline = [at(-5, -10), at(PER_ROW * P + 5, -10), at(PER_ROW * P + 5, 2 * D + 10), at(-5, 2 * D + 10)].map((p) => pct(p, w, h));
  const r = fillLotAuto(img, [{ poly, row: "A", index: 5 }], { mask: outline });
  assert.ok(r.stalls.length >= 2 * PER_ROW * 0.8 && r.stalls.length <= 2 * PER_ROW, `${r.stalls.length}`);
});

test("templates come from the longest rows; new spaces get unused row letters", () => {
  const sq = (x, y) => [{ x, y }, { x: x + 1, y }, { x: x + 1, y: y + 2 }, { x, y: y + 2 }];
  const stalls = [];
  for (let i = 0; i < 7; i += 1) stalls.push({ row: "A", index: i + 1, poly: sq(i, 0) });
  for (let i = 0; i < 3; i += 1) stalls.push({ row: "B", index: i + 1, poly: sq(i, 5) });
  const t = templatesFrom(stalls);
  assert.equal(t.length, 1);
  assert.equal(t[0].row, "A");
  assert.equal(t[0].index, 4);
  const added = labelNew([{ row: "A", index: 1, poly: sq(0, 9) }, { row: "B", index: 1, poly: sq(0, 12) }], stalls);
  assert.deepEqual(added.map((s) => s.label), ["C1", "D1"]);
});
