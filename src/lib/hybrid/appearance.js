// Vehicle appearance "fingerprints" for matching the same car between the
// entrance camera, the PTZ cameras and the exit camera, without reading or
// storing number plates.
//
// A fingerprint is { color: number[16], size: [length, width, height] | null,
// shape: number | null }:
//   color  - a colour histogram over the middle of the car's box: 12 hue bins
//            for coloured paint, plus black, dark grey, light grey/silver,
//            white (most cars are one of those four, which is why two cars
//            often look alike: see the "margin" rules in tags.js).
//   size   - metres, when the camera knows its ground scale (else null).
//   shape  - box height / width in the picture, a rough body-type cue.
//   detail - optional: a re-identification embedding (a vector from a
//            vehicle re-ID network: wheels, roof racks, dents, stickers). The
//            app does NOT compute one yet; the simulation can model one.
// Nothing in a fingerprint identifies a person or a plate; tags.js deletes it
// when the car leaves.

export const COLOR_BINS = 16;
const HUE_BINS = 12;

/** One pixel (0..255 each) to its colour bin. */
export function colorBin(r, g, b) {
  const max = Math.max(r, g, b), min = Math.min(r, g, b);
  const v = max / 255, s = max ? (max - min) / max : 0;
  if (s < 0.22 || v < 0.12) {
    if (v < 0.22) return HUE_BINS; // black
    if (v < 0.48) return HUE_BINS + 1; // dark grey
    if (v < 0.8) return HUE_BINS + 2; // light grey / silver
    return HUE_BINS + 3; // white
  }
  let h;
  const d = max - min;
  if (max === r) h = ((g - b) / d) % 6;
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  h = (h * 60 + 360) % 360;
  return Math.min(HUE_BINS - 1, Math.floor(h / (360 / HUE_BINS)));
}

/**
 * Fingerprint from camera pixels (ImageData-like {width, height, data}) and a
 * box {x, y, w, h} in pixels. Only the middle 60% of the box is used (the car
 * body, not the road around it). metresPerPixel: optional ground scale at the
 * box, to fill in `size`.
 */
export function fingerprintFromPixels(image, box, { metresPerPixel = null, step = 2 } = {}) {
  const hist = new Array(COLOR_BINS).fill(0);
  const x0 = Math.max(0, Math.floor(box.x + box.w * 0.2)), x1 = Math.min(image.width, Math.ceil(box.x + box.w * 0.8));
  const y0 = Math.max(0, Math.floor(box.y + box.h * 0.2)), y1 = Math.min(image.height, Math.ceil(box.y + box.h * 0.8));
  let n = 0;
  for (let y = y0; y < y1; y += step) for (let x = x0; x < x1; x += step) {
    const i = (y * image.width + x) * 4;
    hist[colorBin(image.data[i], image.data[i + 1], image.data[i + 2])] += 1;
    n += 1;
  }
  const color = n ? hist.map((c) => c / n) : hist;
  const size = metresPerPixel ? [Math.max(box.w, box.h) * metresPerPixel, Math.min(box.w, box.h) * metresPerPixel, null] : null;
  return { color, size, shape: box.w ? box.h / box.w : null };
}

/** Bhattacharyya coefficient of two histograms (1 = identical). */
export function colorSimilarity(a, b) {
  let s = 0;
  for (let i = 0; i < COLOR_BINS; i += 1) s += Math.sqrt(Math.max(0, a[i] || 0) * Math.max(0, b[i] || 0));
  return Math.min(1, s);
}

// How far apart two size readings of the SAME car usually are (metres): the
// spread of a box-based estimate, not of real car sizes.
const SIZE_SIGMA = [0.6, 0.3, 0.25];

// detail vectors: unit spread between cars; this scale makes two readings of
// the same car (noise ~0.5) score ~0.37 and two different cars ~0.007.
const DETAIL_SCALE = 0.5;

/** 0..1: how alike two fingerprints are. Missing parts are left out. */
export function similarity(a, b) {
  if (!a || !b) return 0;
  let s = colorSimilarity(a.color, b.color) ** 2; // squared: sharpens "same colour" vs "close"
  if (a.size && b.size) {
    let q = 0;
    for (let i = 0; i < 3; i += 1) {
      if (a.size[i] == null || b.size[i] == null) continue;
      q += ((a.size[i] - b.size[i]) / SIZE_SIGMA[i]) ** 2;
    }
    s *= Math.exp(-q / 2);
  }
  if (a.shape != null && b.shape != null) s *= Math.exp(-(((a.shape - b.shape) / 0.25) ** 2) / 2);
  if (a.detail && b.detail) {
    let d2 = 0;
    for (let i = 0; i < a.detail.length; i += 1) d2 += (a.detail[i] - b.detail[i]) ** 2;
    s *= Math.exp(-d2 / a.detail.length / DETAIL_SCALE);
  }
  return s;
}

/** Running average of fingerprints of one car (n readings so far in `a`). */
export function blend(a, b, n = 1) {
  if (!a) return b;
  if (!b) return a;
  const w = 1 / (n + 1);
  const mix = (x, y) => (x == null ? y : y == null ? x : x * (1 - w) + y * w);
  return {
    color: a.color.map((v, i) => mix(v, b.color[i])),
    size: a.size && b.size ? a.size.map((v, i) => mix(v, b.size[i])) : a.size || b.size,
    shape: mix(a.shape, b.shape),
    detail: a.detail && b.detail ? a.detail.map((v, i) => mix(v, b.detail[i])) : a.detail || b.detail || null,
  };
}
