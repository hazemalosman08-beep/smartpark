// Independent check for unsupported whole drafts. Operate on source pixels
// and candidate centers only. Do not infer the content of an excluded area.
export function inspectDraft(image, draft) {
  const { data, width, height } = image
  if (
    draft.width !== width ||
    draft.height !== height ||
    data.length !== 4 * width * height
  )
    throw Error('Use the original scan image to check a draft.')
  const points = draft.spaces.filter((s) => s.source !== 'inferred')
  const pitch = draft.sourceWidthPx
  if (!points.length || !(pitch >= 3.5 && pitch <= 25))
    return { hold: false, checked: false, reason: null }
  const { floor, round, min, max, abs } = Math
  let n = 0,
    total = 0,
    sum2 = 0,
    warm = 0,
    bright = 0,
    dark = 0,
    blue = 0
  const maxLag = floor(pitch * 0.8)
  const counts = new Uint32Array(maxLag + 1)
  const sums = new Float64Array(maxLag + 1)
  const level = (i) => (3 * data[i] + 6 * data[i + 1] + data[i + 2]) / 10
  // Compare strong, thin stripes across multiple spacings. Solar cells
  // repeat more frequently along a row than passenger car dividers do.
  function sample(j, step, before, after, lum) {
    if (before < 2 || after < 2) return
    const edge = (k) =>
      level(k) - 0.5 * (level(k - 2 * step) + level(k + 2 * step))
    if (maxLag < 5 || lum < 135 || edge(j) < 40) return
    for (let k = 4; k <= maxLag; k++) {
      if (before >= k + 2) {
        counts[k]++
        sums[k] += Number(edge(j - k * step) > 30)
      }
      if (after >= k + 2) {
        counts[k]++
        sums[k] += Number(edge(j + k * step) > 30)
      }
    }
  }
  const r = round(pitch * 0.8),
    stride = Math.ceil(points.length / 256)
  for (let p = 0; p < points.length; p += stride) {
    const [cx, cy] = points[p].center
    for (
      let y = max(0, floor(cy) - r);
      y <= min(height - 1, floor(cy) + r);
      y++
    )
      for (
        let x = max(0, floor(cx) - r);
        x <= min(width - 1, floor(cx) + r);
        x++
      ) {
        const i = 4 * (x + y * width),
          lum = level(i)
        n++
        total += lum
        sum2 += lum * lum
        if (lum > 195) bright++
        if (lum < 110) dark++
        if (data[i] > data[i + 2] + 15) warm++
        if (data[i + 2] > data[i] + 10) blue++
        sample(i, 4, x, width - 1 - x, lum)
        sample(i, 4 * width, y, height - 1 - y, lum)
      }
  }
  if (!n) return { hold: true, checked: false, reason: 'Invalid sample region' }
  const mean = total / n,
    deviation = Math.sqrt(max(0, sum2 / n - mean * mean))
  let repeat = 0,
    barDensity = 0
  for (let k = 4; k <= maxLag; k++) {
    if (counts[k] < n * 0.04 || counts[k] < 160) continue
    repeat = max(repeat, sums[k] / counts[k])
    barDensity = max(barDensity, counts[k] / n)
  }
  let reason = null
  if (repeat > 0.38 && barDensity > 0.1 && blue / n > 0.08)
    reason = 'Repeating grid. Exclude panel arrays and rooftops.'
  else if (
    deviation < 10 &&
    warm / n > 0.95 &&
    bright / n < 0.002 &&
    dark / n < 0.002
  )
    reason = 'Uniform ground. Check for visible pavement markings.'
  else if (mean > 195 && deviation < 16 && dark / n < 0.003 && warm / n > 0.45)
    reason =
      'Low contrast on a bright surface. Check the lot outline and exclude roofs.'
  // Rows of vents on pale roofs have thin repeating dark bands.
  // Require strong contrast AND a second repetition test. Ordinary
  // bright concrete and regularly spaced paint are insufficient.
  const roofGrid =
    bright / n > 0.52 &&
    deviation > 24 &&
    repeat > 0.2 &&
    barDensity > 0.015 &&
    barDensity < 0.19 &&
    warm / n < 0.25
  // Varied colors break the regularity of a roof. A mix of parked
  // vehicles can look like repeated panels on an interpolated image.
  const blueGrid = blue / n > 0.28 && (warm / n < 0.1 || repeat > 0.16)

  // Strong, thin repeated bands with very little bright paint can be a
  // carport roof. In a coarse image, scattered vents on a nearly neutral
  // roof can trigger many boxes with no repeat at a parking-space pitch.
  const covered =
    pitch >= 7 && barDensity > 0.2 && bright / n < 0.01 && warm / n < 0.1
  const vents =
    pitch < 7 &&
    points.length >= 30 &&
    warm / n + blue / n < 0.02 &&
    deviation > 18 &&
    bright / n > 0.025 &&
    dark / n < 0.04
  const texture =
    !reason &&
    ((pitch >= 7 && (blueGrid || roofGrid)) || covered || vents) &&
    points.length >= 8
      ? textureRepeat(image, points, pitch)
      : 0
  const unsupported =
    (vents && texture < 0.2) ||
    (blueGrid &&
      pitch >= 7 &&
      points.length >= 12 &&
      texture < 0.22 &&
      warm / n < 0.005 &&
      dark / n < 0.002 &&
      bright / n < 0.05 &&
      deviation > 14)
  if (!reason && unsupported)
    reason =
      'Weak row evidence on a uniform surface. Exclude roofs and service areas.'
  const ambiguous =
    !reason &&
    (texture > (covered && !blueGrid ? 0.55 : 0.32) ||
      (pitch >= 7 && deviation < 8 && mean > 170 && dark / n < 0.002))
  if (!reason && texture > (covered && !blueGrid ? 0.55 : 0.32))
    reason =
      'Repeating surface detail. Check for panel arrays, roofs or trusses.'
  if (!reason && pitch >= 7 && deviation < 8 && mean > 170 && dark / n < 0.002)
    reason =
      'Little contrast on a pale surface. Check the pavement and roof mask.'
  // Only reconsider ambiguous texture or pale-pavement holds. Never
  // override a strong panel grid, a masked area, or an empty result.
  const aisleEvidence = !!(
    ambiguous &&
    pitch >= 7 &&
    repeat < 0.25 &&
    barDensity < 0.25 &&
    (deviation < 18 ||
      (deviation > 35 && bright / n > 0.035 && dark / n > 0.08)) &&
    paintedAisles(image, points, pitch)
  )
  if (aisleEvidence) reason = null
  return {
    aisleEvidence,
    texture,
    hold: !!reason,
    checked: true,
    reason,
    mean,
    deviation,
    warm: warm / n,
    blue: blue / n,
    dark: dark / n,
    bright: bright / n,
    repeat,
    barDensity,
  }
}
export function screenDraft(image, draft) {
  const screening = inspectDraft(image, draft)
  if (!screening.hold) return { ...draft, screening, withheldCount: 0 }
  return {
    ...draft,
    screening,
    reviewRequired: true,
    withheldCount: draft.spaces.length,
    spaces: [],
    ...(draft.geojson ? { geojson: { ...draft.geojson, features: [] } } : {}),
  }
}

// Check for a translated copy of the same texture in many separate
// candidates. A painted line by itself is insufficient evidence.
// Compare detail after removing the local brightness gradient.
function textureRepeat(image, points, pitch) {
  const { width: w, height: h, data } = image
  const luma = (x, y) => {
    const i = (y * w + x) * 4
    return (3 * data[i] + 6 * data[i + 1] + data[i + 2]) * 0.1
  }
  const r = Math.max(1, Math.round(pitch * 0.13))
  const detail = (x, y) =>
    luma(x, y) -
    0.25 * (luma(x - r, y) + luma(x + r, y) + luma(x, y - r) + luma(x, y + r))
  const samples = []
  function add(i, k) {
    const a = points[i].center
    const x = Math.floor(a[0] + pitch * (((k * 0.61803399) % 1) - 0.5))
    const y = Math.floor(a[1] + pitch * (((k * 0.41421356) % 1) - 0.5) * 1.5)
    if (x < r || y < r || x >= w - r || y >= h - r) return
    const t = detail(x, y)
    samples.push({ x, y, t })
  }
  for (let k = 0; k < 600; k++) add(Math.floor((k * points.length) / 600), k)
  function compare(i, j) {
    let num = 0,
      den = 0,
      n = 0
    for (const { x, y, t } of samples) {
      if (x + i < r || y + j < r || x + i >= w - r || y + j >= h - r) continue
      const z = detail(x + i, y + j)
      num += z * t
      den += t * t + z * z
      n++
    }
    if (n < 350 || den < n * 3) return 0
    return (2 * num) / den
  }
  let best = 0
  const max = Math.ceil(pitch * 2.8)
  for (let i = -max; i <= max; i++)
    for (let j = 0; j <= max; j++) {
      if (i * i + j * j < (0.8 * pitch) ** 2 || i * i + j * j > max * max)
        continue
      const s = compare(i, j)
      if (s > best) {
        best = s
      }
    }
  return best
}

// For faint markings, require many independently detected pairs separated
// by actual empty aisles. Also compare the stripe response in the pair
// with the response across the lane. Repeating roofs lack that break.
function paintedAisles(image, points, pitch) {
  if (points.length < 28) return false
  const { width: w, height: h, data } = image
  const { abs, sin, cos, floor, min, max } = Math
  const lum = (x, y) => {
    const i = (floor(x) + w * floor(y)) * 4
    return 0.3 * data[i] + 0.59 * data[i + 1] + 0.11 * data[i + 2]
  }
  let eligible = 0,
    hit = 0,
    side = [0, 0]
  const step = Math.ceil(points.length / 180)
  for (let i = 0; i < points.length; i += step) {
    const p = points[i]
    if (!Number.isFinite(p.angle)) continue
    const [x, y] = p.center,
      a = (p.angle * Math.PI) / 180,
      c = cos(a),
      s = sin(a)
    let left = 0,
      right = 0,
      above = 0,
      below = 0
    for (const q of points) {
      if (q === p) continue
      const dx = (q.center[0] - x) / pitch,
        dy = (q.center[1] - y) / pitch
      if (abs(dx) > 4 || abs(dy) > 4) continue
      const u = c * dx + s * dy,
        v = c * dy - s * dx
      if (abs(v) < 0.27 && abs(u) > 0.7 && abs(u) < 2.35) {
        if (u < 0) left++
        else right++
      }
      if (abs(u) < 2.35 && abs(v) > 1.38 && abs(v) < 2.65) {
        if (v < 0) above++
        else below++
      }
    }
    if (!left || !right || max(above, below) < 3 || min(above, below) > 0)
      continue

    const sign = above > below ? -1 : 1
    const at = (u, v) => {
      const l = x + pitch * (c * u - s * sign * v),
        t = y + pitch * (s * u + c * sign * v)
      if (l < 0 || l >= w || t < 0 || t >= h) return NaN
      return lum(l, t)
    }
    let lane = 0,
      bay = 0,
      n = 0,
      contrast = 0,
      across = 0
    for (const v of [-0.48, -0.24, 0, 0.24, 0.48]) {
      for (const u of [-0.5, 0.5]) {
        const stripe = (d) =>
          at(u, d) - 0.5 * (at(u - 0.31, d) + at(u + 0.31, d))
        const b = stripe(v),
          l = stripe(v - 2.03)
        if (!Number.isFinite(b + l)) continue
        contrast += abs(at(u, v) - at(0, v))
        across += abs(at(u, v - 2.03) - at(0, v - 2.03))
        bay += min(18, max(-12, b))
        lane += min(18, max(-12, l))
        n++
      }
    }
    if (n < 8) continue
    eligible++
    if (
      (bay / n > 2 && (bay - lane) / n > 2) ||
      (contrast / n > 19 && contrast > 2 * across)
    ) {
      hit++
      side[sign > 0 ? 0 : 1]++
    }
  }

  return (
    eligible >= 14 &&
    hit >= max(10, eligible * 0.55) &&
    hit >= (points.length / step) * 0.32 &&
    min(...side) >= 3
  )
}
