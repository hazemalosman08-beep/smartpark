// SmartPark | Pure pixel detector + browser adapter. All coordinates are in the source image.
const { cos, sin, PI, round, min, max, abs, floor, hypot } = Math
const rad = PI / 180,
  clamp = (x, a, b) => max(a, min(b, x))
function median(a) {
  a.sort((x, y) => x - y)
  return a[a.length >> 1] ?? 0
}
function localPoint(x, y, cx, cy, a) {
  return [cx + x * cos(a) - y * sin(a), cy + x * sin(a) + y * cos(a)]
}
function finite(...args) {
  if (!args.every(Number.isFinite))
    throw new TypeError('Expected finite coordinates and dimensions')
}

/** Construct an editable row, given the midpoints of its two end dividers. */
export function makeRow(start, end, count, depth, source = 'manual') {
  const [x, y] = start,
    [u, v] = end
  finite(x, y, u, v, count, depth)
  const length = hypot(u - x, v - y)
  if (
    !Number.isInteger(count) ||
    count < 1 ||
    count > 10000 ||
    length === 0 ||
    depth <= 0
  )
    throw new RangeError('Invalid row dimensions')
  const a = Math.atan2(v - y, u - x),
    w = length / count
  const spaces = Array.from({ length: count }, (_, i) => {
    const at = (dx, dy) => localPoint(w * (i + dx), dy * depth, x, y, a)
    return {
      center: at(0.5, 0),
      polygon: [at(0, -0.5), at(1, -0.5), at(1, 0.5), at(0, 0.5)],
      width: w,
      depth,
      angle: a / rad,
      source,
      status: 'unknown',
    }
  })
  return { angle: a / rad, spaces }
}
export function buildLot(width, height, rows, diagnostics = []) {
  let count = 0
  rows = rows
    .filter((r) => r.spaces.length)
    .map((row, i) => {
      const id = 'R' + (i + 1)
      return {
        ...row,
        id,
        spaces: row.spaces.map((s, j) => {
          count++
          return { ...s, id: id + '-' + (j + 1) }
        }),
      }
    })
  return { version: 1, width, height, count, rows, diagnostics }
}
// A compact geometry contract for an XZ ground plane (Y up). Units are pixels unless scaled.
export function toScene(lot, unitsPerPixel = 1) {
  if (!(unitsPerPixel > 0 && Number.isFinite(unitsPerPixel)))
    throw new RangeError('Scale must be positive')
  const at = ([x, y]) => [
    (x - lot.width / 2) * unitsPerPixel,
    0,
    (y - lot.height / 2) * unitsPerPixel,
  ]
  return lot.rows.flatMap((row) =>
    row.spaces.map((s) => ({
      id: s.id,
      position: at(s.center),
      rotationY: -s.angle * rad,
      width: s.width * unitsPerPixel,
      depth: s.depth * unitsPerPixel,
      corners: s.polygon.map(at),
      status: s.status,
    })),
  )
}

function grayscale({ data, width: w, height: h }) {
  if (
    !Number.isInteger(w) ||
    !Number.isInteger(h) ||
    w < 1 ||
    h < 1 ||
    data?.length !== 4 * w * h
  )
    throw new TypeError('Expected 8-bit RGBA pixels')
  const lum = new Uint8Array(w * h)
  for (let i = 0; i < lum.length; i++)
    lum[i] =
      (data[i * 4] * 77 + data[i * 4 + 1] * 150 + data[i * 4 + 2] * 29) >> 8
  return lum
}
// A stroke is brighter than BOTH flanks. This rejects most curbs and roof edges.
function sampleRidges(gray, w, h) {
  const points = []
  const step = max(1, floor(Math.sqrt((w * h) / 500000)))
  for (let y = 5; y < h - 5; y += step)
    for (let x = 5; x < w - 5; x += step) {
      let i = y * w + x
      let score =
        gray[i] -
        min(
          max(gray[i - 2], gray[i + 2]),
          max(gray[i - 2 * w], gray[i + 2 * w]),
        )
      if (score >= 4) points.push(i)
    }
  return points
}
function directions(img, w, h) {
  const points = sampleRidges(img, w, h)
  if (points.length < 20) return []
  // Maximize extended line support. Use deterministic subsampling on large images.
  const scores = []
  const stride = max(1, points.length / 6500)
  function support(deg) {
    const a = deg * rad,
      offsets = []
    for (const d of [-8, -5, -2, 2, 5, 8]) {
      const x = -sin(a) * d,
        y = cos(a) * d
      const off = (n) => round(x + n * cos(a)) + round(y + n * sin(a)) * w
      offsets.push([off(0), off(-2.5), off(2.5)])
    }
    let score = 0
    for (let j = 0; j < points.length; j += stride) {
      const i = points[floor(j)]
      if (
        i < 10 * w ||
        i >= img.length - 10 * w ||
        i % w < 10 ||
        i % w >= w - 10
      )
        continue
      let sum = 0,
        n = 0
      for (const [p, l, r] of offsets) {
        let s = img[i + p] - max(img[i + l], img[i + r])
        if (s > 2) {
          n++
          sum += min(s, 22)
        }
      }
      if (n >= 3) score += sum * (n - 2)
    }
    return score
  }
  for (let i = 0; i < 180; i += 2) scores.push({ angle: i, score: support(i) })
  scores.sort((a, b) => b.score - a.score)
  const out = []
  for (let p of scores) {
    if (!p.score || p.score < 0.4 * scores[0].score || out.length === 3) break
    if (out.every((q) => abs(sin((p.angle - q) * rad)) > 0.38))
      out.push(p.angle > 90 ? p.angle - 180 : p.angle)
  }
  return out
}

function rotate(gray, w, h, deg) {
  const a = deg * rad,
    c = cos(a),
    s = sin(a)
  const W = Math.ceil(abs(c) * w + abs(s) * h),
    H = Math.ceil(abs(s) * w + abs(c) * h)
  const back = (x, y) => localPoint(x - W / 2, y - H / 2, w / 2, h / 2, a)
  const lum = new Uint8Array(W * H)
  for (let y = 0; y < H; y++) {
    let [u, v] = back(0, y)
    for (let i = y * W, j = i + W; i < j; i++, u += c, v += s) {
      if (u < 0 || v < 0 || u >= w - 1 || v >= h - 1) continue
      const x = floor(u),
        z = floor(v),
        p = z * w + x,
        dx = u - x,
        dy = v - z
      lum[i] = round(
        (gray[p] * (1 - dx) + gray[p + 1] * dx) * (1 - dy) +
          (gray[p + w] * (1 - dx) + gray[p + w + 1] * dx) * dy,
      )
    }
  }
  return { lum, W, H, back }
}
function strokes({ lum, W, H }, radius) {
  const ridge = new Float32Array(lum.length),
    prefix = new Float32Array(lum.length + W)
  for (let y = 0; y < H; y++)
    for (let x = radius; x < W - radius; x++) {
      const i = y * W + x
      ridge[i] = clamp(
        lum[i] - max(lum[i - radius], lum[i + radius]) - 1,
        0,
        32,
      )
    }
  for (let x = radius; x < W - radius; x++) {
    for (let i = x; i < lum.length; i += W) {
      let value = ridge[i]
      if (value > 0) {
        let support = 0
        for (let k = -3; k <= 3; k++) if (ridge[i + k * W] > 1.5) support++
        value *= support >= 5 ? 1 : support >= 4 ? 0.43 : 0.07
      }
      prefix[i + W] = prefix[i] + value
    }
  }
  return { ridge, prefix }
}
// Autocorrelation of vertical stroke strength gives the dominant divider spacing.
function pitch({ W, H }, prefix, lo, hi) {
  const values = new Float64Array(hi * 2 + 5)
  for (let y = 0; y < H - 12; y += 5)
    for (let x = 3; x < W - 4; x++) {
      const i = y * W + x
      const v = prefix[i + W * 12] - prefix[i]
      if (v < 26) continue
      for (let j = 0; j < min(W - x, values.length); j++) {
        const a = prefix[i + j + W * 12] - prefix[i + j]
        if (a >= 18) values[j] += min(v, 180) * min(a, 180)
      }
    }
  if (!values[0]) return 0
  const prominence = (k) => {
    const dx = max(2, round(k * 0.29))
    return (values[k] - (values[k - dx] + values[k + dx]) * 0.5) / values[0]
  }
  let best = 0.065,
    spacing = 0
  for (let k = lo; k <= hi; k++) {
    if (values[k] < values[k - 1] || values[k] < values[k + 1]) continue
    const score =
      prominence(k) +
      (0.3 * (values[k * 2] - (values[k * 2 - 3] + values[k * 2 + 3]) / 2)) /
        values[0]
    if (score > best * (spacing && k > spacing * 1.75 ? 1.55 : 1)) {
      best = score
      const u = values[k - 1],
        v = values[k],
        z = values[k + 1]
      spacing = k + clamp((0.5 * (u - z)) / (u - 2 * v + z || 1), -0.5, 0.5)
    }
  }
  return spacing
}
// Refine orientation by measuring long coherent strokes near the coarse optimum.
function refine(img, w, h, deg, d) {
  const a = deg * rad,
    c = cos(a),
    s = sin(a),
    pts = []
  const stride = max(1, round(Math.sqrt((w * h) / 380000)))
  const l = round(c * 2.5) + w * round(s * 2.5)
  for (let y = 4; y < h - 4; y += stride)
    for (let x = 4; x < w - 4; x += stride) {
      const i = y * w + x
      if (img[i] - max(img[i - l], img[i + l]) > 4) pts.push([x, y])
    }
  let best = 0,
    angle = deg
  for (let i = -16; i <= 16; i++) {
    const b = (deg + i * 0.25) * rad,
      u = cos(b),
      v = sin(b),
      off = round(2.5 * u) + w * round(2.5 * v)
    let score = 0
    for (let j = 0; j < pts.length; j += max(1, Math.ceil(pts.length / 8000))) {
      const [x, y] = pts[j]
      let n = 0
      for (let t = -4; t <= 4; t++) {
        const X = round(x - v * t * d * 0.32),
          Y = round(y + u * t * d * 0.32)
        if (X < 4 || X >= w - 4 || Y < 4 || Y >= h - 4) continue
        const p = X + Y * w
        n += clamp(img[p] - max(img[p - off], img[p + off]) - 1, 0, 14)
      }
      score += n * n
    }
    if (score > best) {
      best = score
      angle = deg + i * 0.25
    }
  }
  return angle
}
function profile({ W, H }, prefix, y, half) {
  const lo = clamp(round(y - half), 0, H),
    hi = clamp(round(y + half), 0, H)
  const p = new Float32Array(W)
  for (let x = 0; x < W; x++)
    p[x] = (prefix[hi * W + x] - prefix[lo * W + x]) / (hi - lo || 1)
  return p
}
function peaks(p, w, threshold) {
  const out = [],
    r = max(1, round(0.31 * w))
  for (let x = 2; x < p.length - 2; x++) {
    if (p[x] < threshold) continue
    let good = true
    for (let k = 1; k <= r; k++)
      if (p[x - k] >= p[x] || p[x + k] > p[x]) {
        good = false
        break
      }
    if (good)
      out.push({
        x:
          x +
          clamp(
            (0.5 * (p[x - 1] - p[x + 1])) /
              (p[x - 1] + p[x + 1] - 2 * p[x] || 1),
            -0.5,
            0.5,
          ),
        v: p[x],
      })
  }
  return out
}
// Track successive stripes. One missing divider can be interpolated between strong neighbors.
function chains(p, w, threshold, minSpaces, bridge) {
  const pts = peaks(p, w, threshold),
    runs = []
  for (let i = 0; i < pts.length; i++) {
    if (pts[i].used) continue
    const seq = [pts[i]]
    let width = w,
      j = i
    while (j < pts.length - 1) {
      let score = 0,
        next = -1,
        gap = 0
      for (let k = j + 1; k < pts.length; k++) {
        const dx = pts[k].x - pts[j].x
        if (dx > 2.19 * w) break
        const n = round(dx / width)
        if (n !== 1 && !(bridge && n === 2)) continue
        const e = abs(dx - n * width) / width
        if (e > 0.2 || abs(dx / n - w) > 0.21 * w) continue
        let value = ((1 - e * 4) * min(12, pts[k].v)) / (n === 2 ? 4 : 1)
        if (value > score) {
          score = value
          next = k
          gap = n
        }
      }
      if (next === -1) break
      if (gap === 2) seq.push({ x: (pts[j].x + pts[next].x) / 2, v: 0 })
      seq.push(pts[next])
      j = next
      width = (pts[j].x - pts[i].x) / (seq.length - 1)
    }
    let seen = seq.filter((p) => p.v)
    if (
      seq.length <= minSpaces ||
      seen.length < minSpaces + 1 ||
      seen.length < seq.length * 0.74
    )
      continue
    for (let pt of seen) pt.used = true
    const dx = (seq.at(-1).x - seq[0].x) / (seq.length - 1)
    if (
      seq.filter((pt, k) => abs(pt.x - seq[0].x - dx * k) > 0.24 * w).length >
      seq.length * 0.35
    )
      continue
    runs.push({
      seq,
      seen,
      dx,
      x: seq[0].x,
      end: seq.at(-1).x,
      strength: median(seen.map((p) => p.v)),
    })
  }
  return runs
}
function bands(rot, st, w, opts) {
  const { W, H } = rot,
    { prefix } = st,
    { contrast, minSpaces, depthRatio, bridge } = opts
  const seeds = []
  const step = max(2, round(w * 0.36))
  for (let y = step; y < H; y += step) {
    const p = profile(rot, prefix, y, w * 0.64)
    for (const chain of chains(p, w, contrast, minSpaces, bridge)) {
      seeds.push({
        ...chain,
        y,
        score: chain.seen.length * Math.sqrt(chain.strength),
      })
    }
  }
  seeds.sort((a, b) => b.score - a.score)
  const out = []
  for (const seed of seeds) {
    const { x, end, y, seen, dx } = seed,
      depth = dx * depthRatio
    if (
      out.some(
        (r) =>
          abs(y - r.y) < depth * 0.53 &&
          min(end, r.end) - max(x, r.x) > 0.55 * (end - x),
      )
    )
      continue
    // Measure the painted band across the entire run to tolerate vehicles occluding part of a stripe.
    const signal = (j) => {
      if (j < 0 || j >= H) return 0
      let sum = 0
      const p = profileAt(j)
      for (const { x } of seen) {
        const k = round(x)
        sum += clamp(
          max(p(k), p(k - 1) * 0.85, p(k + 1) * 0.85) -
            0.45 * (p(k + round(w * 0.35)) + p(k - round(w * 0.35))),
          0,
          12,
        )
      }
      return sum / seen.length
    }
    function profileAt(j) {
      const r = max(1, round(w * 0.13)),
        lo = max(0, j - r),
        hi = min(j + r + 1, H)
      return (k) =>
        k >= 0 && k < W
          ? (prefix[hi * W + k] - prefix[lo * W + k]) / (hi - lo)
          : 0
    }
    const threshold = max(contrast * 0.55, min(seed.strength * 0.29, 3.5))
    function boundary(dir) {
      let last = y
      for (let j = y; j >= 0 && j < H && abs(y - j) < depth * 2.34; j += dir) {
        if (signal(j) >= threshold) last = j
        if (abs(j - last) > dx * 0.32) break
      }
      return last
    }
    const a = boundary(-1),
      b = boundary(1),
      span = b - a + 1
    if (span < depth * 0.62 || span > depth * 2.6) continue
    const n = span > depth * 1.5 ? 2 : 1
    for (let k = 0; k < n; k++) {
      const cy = a + ((k + 0.5) * span) / n
      const length = clamp(span / n, 0.82 * depth, depth * 1.13)
      const p = profile(rot, prefix, cy, length * 0.4)
      const lines = seed.seq.map(({ x }) => {
        const r = max(1, round(w * 0.14))
        let val = 0
        for (let j = -r; j <= r; j++) val = max(val, p[round(x) + j] || 0)
        return val
      })
      const floorValues = []
      for (let xi = round(x); xi < end; xi++) floorValues.push(p[xi])
      const noise = median(floorValues)
      if (median([...lines]) < max(contrast, noise * 2.8 + 1.2)) continue
      if (
        lines.length <= 9 &&
        median([...lines]) < max(contrast * 1.3, noise * 3.1 + 2)
      )
        continue
      const strong = lines.filter((v) => v >= contrast * 0.83).length
      if (strong < minSpaces + 1 || strong < lines.length * 0.68) continue
      out.push({ ...seed, y: cy, depth: length, lines })
    }
  }
  return out
}
function contains(poly, x, y) {
  let yes = false
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
    const [u, v] = poly[i],
      [s, t] = poly[j]
    if (v > y !== t > y && x < ((s - u) * (y - v)) / (t - v) + u) yes = !yes
  }
  return yes
}
function overlap(a, b) {
  const dx = b.center[0] - a.center[0],
    dy = b.center[1] - a.center[1],
    ang = a.angle * rad
  return (
    abs(dx * cos(ang) + dy * sin(ang)) < a.width * 0.67 &&
    abs(dy * cos(ang) - dx * sin(ang)) < a.depth * 0.62
  )
}
/** Detect repeated bays in a near-orthographic overhead RGBA image. */
export function detectPixels(image, options = {}) {
  const { width, height } = image
  const opts = {
    minWidth: 7,
    maxWidth: 72,
    minSpaces: 4,
    contrast: 3.5,
    depthRatio: 2.08,
    bridge: true,
    ...options,
  }
  const { minWidth, maxWidth, minSpaces, contrast, depthRatio, region } = opts
  finite(minWidth, maxWidth, minSpaces, contrast, depthRatio)
  if (
    minWidth < 5 ||
    maxWidth < minWidth ||
    maxWidth > 512 ||
    !Number.isInteger(minSpaces) ||
    minSpaces < 2 ||
    contrast <= 0 ||
    depthRatio <= 0
  )
    throw new RangeError('Invalid detector options')
  if (
    options.widthPx != null &&
    !(options.widthPx >= 5 && options.widthPx <= 512)
  )
    throw new RangeError('Invalid widthPx')
  if (region && region.length < 3)
    throw new RangeError('Region needs at least three points')
  const img = grayscale(image)
  if (region)
    for (let y = 0; y < height; y++)
      for (let x = 0; x < width; x++)
        if (!contains(region, x, y)) img[y * width + x] = 0
  const angles = opts.angles ?? directions(img, width, height)
  const diagnostics = [],
    candidates = []
  for (let angle of angles) {
    finite(angle)
    let rot = rotate(img, width, height, angle)
    let spacing =
      opts.widthPx ??
      pitch(rot, strokes(rot, 2).prefix, Math.ceil(minWidth), floor(maxWidth))
    if (!spacing) {
      diagnostics.push({ angle, widthPx: null, reason: 'No regular spacing' })
      continue
    }
    if (!opts.angles) {
      angle = refine(img, width, height, angle, spacing)
      rot = rotate(img, width, height, angle)
    }
    const st = strokes(rot, clamp(round(0.137 * spacing), 2, 6))
    spacing =
      opts.widthPx ||
      pitch(rot, st.prefix, Math.ceil(minWidth), floor(maxWidth)) ||
      spacing
    const runs = bands(rot, st, spacing, opts)
    diagnostics.push({ angle, widthPx: spacing, bands: runs.length })
    for (const run of runs) {
      const { x, y, end, depth, lines, seq } = run
      const row = makeRow(
        rot.back(x, y),
        rot.back(end, y),
        seq.length - 1,
        depth,
        'detected',
      )
      row.spaces.forEach((s, j) => {
        const weak = min(lines[j], lines[j + 1])
        if (!seq[j].v || !seq[j + 1].v || weak < contrast * 0.8)
          s.source = 'inferred'
        s.support = Number(weak.toFixed(2))
      })
      candidates.push({ row, score: run.score })
    }
  }
  // Remove duplicates without joining spaces across a driveway or a masked region.
  const rows = [],
    accepted = []
  for (const { row } of candidates.sort((a, b) => b.score - a.score)) {
    let spaces = []
    function flush() {
      if (spaces.length >= minSpaces) {
        rows.push({ angle: row.angle, spaces })
        accepted.push(...spaces)
      }
      spaces = []
    }
    for (const s of row.spaces) {
      if (
        s.polygon.some(([x, y]) => x < 0 || x > width || y < 0 || y > height) ||
        (region && !contains(region, ...s.center)) ||
        accepted.some((b) => overlap(s, b) || overlap(b, s)) ||
        (!opts.bridge && s.source === 'inferred')
      )
        flush()
      else spaces.push(s)
    }
    flush()
  }
  rows.sort((a, b) => a.spaces[0].center[1] - b.spaces[0].center[1])
  return buildLot(width, height, rows, diagnostics)
}
/** File/Blob or decoded CanvasImageSource in a browser. No image is uploaded. */
export async function detectLot(source, options = {}) {
  if (source?.data && source.width) return detectPixels(source, options)
  const own = source instanceof Blob
  const img = own ? await createImageBitmap(source) : source
  try {
    const width = img.naturalWidth || img.width,
      height = img.naturalHeight || img.height
    if (!width || !height) throw new Error('Decode the image before detection')
    const canvas =
      typeof OffscreenCanvas === 'function'
        ? new OffscreenCanvas(width, height)
        : document.createElement('canvas')
    canvas.width = width
    canvas.height = height
    const ctx = canvas.getContext('2d')
    ctx.drawImage(img, 0, 0)
    return detectPixels(ctx.getImageData(0, 0, width, height), options)
  } finally {
    if (own) img.close()
  }
}
