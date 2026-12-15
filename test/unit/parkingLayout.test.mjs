import assert from 'node:assert/strict'
import { detectPixels, makeRow, buildLot, toScene } from '../../src/lib/vision/parkingLayout/lot.mjs'

// Synthetic overhead with known stripe centers, textured pavement, and optional cars.
function fixture(
  angle,
  step,
  count,
  rows,
  { paint = 80, cars = false, missing = -1 } = {},
) {
  let seed = 34
  const random = () =>
    (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
  const c = Math.cos((angle * Math.PI) / 180),
    s = Math.sin((angle * Math.PI) / 180)
  const width = Math.ceil(
    Math.abs(c) * step * count + Math.abs(s) * step * (rows * 3.6) + 100,
  )
  const height = Math.ceil(
    Math.abs(s) * step * count + Math.abs(c) * step * (rows * 3.6) + 100,
  )
  const data = new Uint8ClampedArray(width * height * 4)
  for (let j = 0; j < height; j++)
    for (let i = 0; i < width; i++) {
      const x = (i - width / 2) * c + (j - height / 2) * s + (step * count) / 2
      const y = (j - height / 2) * c - (i - width / 2) * s
      const k = Math.round(x / step),
        d = Math.abs(x - step * k)
      let v = 143 + 8 * (random() - 0.5) + 8 * Math.sin(y * 0.08)
      for (let r = 0; r < rows; r++) {
        const dy = y - (r - (rows - 1) / 2) * 3.6 * step
        if (Math.abs(dy) > step * 1.02) continue
        if (k >= 0 && k <= count && k !== missing)
          v += paint * Math.max(0, 1 - d / Math.max(1.3, step * 0.072))
        if (
          cars &&
          x > 0 &&
          x < step * count &&
          Math.floor(x / step) % 5 === 1 &&
          d > 0.18 * step &&
          Math.abs(dy) < 0.8 * step
        )
          v = 45 + random() * 10
      }
      data.set([v, v, v, 255], 4 * (i + width * j))
    }
  return { data, width, height }
}
for (const [a, d, n, r, options] of [
  [0, 16, 14, 2],
  [90, 11, 17, 2],
  [-22, 26, 36, 4, { paint: 13, cars: true }],
  [34, 19, 16, 1],
  [0, 20, 12, 1, { missing: 5 }],
  [0, 20, 5, 1, { paint: 0 }],
]) {
  const img = fixture(a, d, n, r, options)
  const lot = detectPixels(img)
  const expected = options?.paint === 0 ? 0 : n * r
  assert.equal(lot.count, expected)
  assert.equal(lot.rows.length, expected ? r : 0)
  if (options?.missing)
    assert.equal(
      lot.rows[0].spaces.filter((s) => s.source === 'inferred').length,
      2,
    )
  for (const row of lot.rows) {
    assert.ok(Math.abs(Math.sin(((row.angle - a) * Math.PI) / 180)) < 0.04)
    for (const space of row.spaces) {
      assert.ok(Math.abs(space.width - d) < 1)
      assert.equal(space.status, 'unknown')
      assert.equal(space.polygon.length, 4)
    }
  }
  assert.equal(toScene(lot).length, expected)
  console.log('Passed', a + '°', expected, 'spaces')
}
const sample = fixture(-21, 22, 15, 2)
const calibrated = detectPixels(sample, { angles: [-21], widthPx: 22 })
assert.equal(calibrated.count, 30)
const manual = buildLot(400, 200, [makeRow([50, 80], [350, 80], 10, 60)])
assert.deepEqual(toScene(manual, 0.1)[0].position, [-13.5, 0, -2])
assert.throws(() => detectPixels(sample, { minWidth: 0 }))
assert.throws(() => makeRow([0, 0], [0, 0], 2, 5))
const two = fixture(0, 20, 12, 2)
const masked = detectPixels(two, {
  region: [
    [0, 0],
    [two.width, 0],
    [two.width, two.height / 2],
    [0, two.height / 2],
  ],
})
assert.equal(masked.count, 12)
console.log(
  'Passed calibration, row editing, scene scale, input validation and region masking',
)
