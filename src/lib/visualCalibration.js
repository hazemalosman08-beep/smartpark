// On-device registration of a camera view to mapped geometry. Coordinates in
// metres east/south relative to the saved space. Never alter the saved pin.
import { referenceHeading } from "./landmarkFix.js";
import { angle, radians } from "./finder.js";

const len = (x, y) => Math.hypot(x, y);
const dist = (a, b) => len(a[0] - b[0], a[1] - b[1]);
const rotate = ([x, y], a) => [x * Math.cos(a) - y * Math.sin(a), x * Math.sin(a) + y * Math.cos(a)];
const relative = (a, b) => [a[0] - b[0], a[1] - b[1]];
const mean = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
const heading = ([x, y]) => Math.atan2(y, x) / radians;
const valid = ([a, b]) => Number.isFinite(a) && Number.isFinite(b);

// Inverse of finder.lens, intersecting the ray with flat ground. Return a
// relative position only. Very shallow rays have unbounded depth uncertainty.
export function groundRay(w, h, aspect, pose) {
  const f = (Math.max(w, h * aspect) * Math.max(1, 1 / aspect)) / (2 * Math.tan(33.5 * radians));
  const yaw = pose.heading * radians,
    pitch = pose.pitch * radians,
    roll = pose.roll * radians;
  const c = Math.cos(yaw),
    s = Math.sin(yaw),
    cp = Math.cos(pitch),
    sp = Math.sin(pitch),
    cr = Math.cos(roll),
    sr = Math.sin(roll);
  return ([u, v]) => {
    const xx = (u - w / 2) / f,
      yy = (h / 2 - v) / f;
    const right = xx * cr - yy * sr,
      up = xx * sr + yy * cr,
      down = -(up * cp + sp);
    if (!(down > 0.085)) return null;
    const forward = cp - up * sp;
    const p = [((right * c + forward * s) * 1.5) / down, ((right * s - forward * c) * 1.5) / down];
    return valid(p) && len(...p) < 16 ? p : null;
  };
}

// Snap to physical ends of striping and exterior wall corners. Do not
// synthesize entrances, inferred car positions, or a match to a similar bay.
export function localFeatures(layout, pos) {
  const points = [],
    edges = [],
    axes = [];
  const seen = new Set();
  const add = (p, kind) => {
    if (!valid(p) || len(p[0] - pos.x, p[1] - pos.y) > 26) return;
    const k = p.map((v) => Math.round(v * 5)).join(",");
    if (!seen.has(k)) {
      points.push({ p, kind });
      seen.add(k);
    }
  };
  const polygons = (shapes, kind) => {
    for (const ring of shapes || []) {
      if (ring.length < 3) continue;
      let long = 0,
        short = Infinity,
        axis;
      for (let i = 0; i < ring.length; i++) {
        const p = ring[i],
          q = ring[(i + 1) % ring.length];
        const d = dist(p, q),
          mid = mean(p, q),
          range = len(mid[0] - pos.x, mid[1] - pos.y);
        if (range > 28 + d / 2) continue;
        add(p, kind);
        if (kind === "wall") add(q, kind);
        edges.push([p, q, kind]);
        if (d > long) {
          long = d;
          axis = heading(relative(q, p));
        }
        short = Math.min(short, d);
      }
      if (kind === "stripe" && long >= 3.5 && long <= 8 && short >= 1.6 && short <= 4.3)
        axes.push({ axis, width: short });
    }
  };
  polygons(layout?.buildings, "wall");
  polygons(layout?.rows, "stripe");
  return { points, edges, axes };
}

// In a frame with two known ground correspondences recover translation and
// yaw. Constrain scale, baseline and correction by independent GPS and motion.
export function fitCorners(matches, pos, pose) {
  if (matches.length !== 2) return null;
  const [a, b] = matches;
  if (![a.map, b.map, a.ray, b.ray].every((p) => p && valid(p))) return null;
  const u = relative(b.ray, a.ray),
    v = relative(b.map, a.map);
  const span = len(...v),
    estimate = len(...u);
  if (span < 2.4 || estimate < 2 || Math.abs(span - estimate) > Math.min(1.7, span * 0.23)) return null;
  const yaw = angle(heading(v) - heading(u));
  if (Math.abs(yaw) > 26) return null;
  const ratio = span / estimate;
  // Mild height compensation. A full unconstrained similarity transform
  // over-corrects for noisy pitch, inaccurate clicks and distant targets.
  const scale = 1 + 0.55 * (ratio - 1);
  const ray = rotate(mean(a.ray, b.ray), yaw * radians);
  const [x, y] = relative(
    mean(a.map, b.map),
    ray.map((v) => v * scale),
  );
  const shift = len(x - pos.x, y - pos.y);
  if (!Number.isFinite(shift + yaw) || shift > Math.min(10, Math.max(3, pos.accuracy * 1.55))) return null;
  return { yaw, x, y, source: "corners" };
}

// Extract thin white/yellow ridges with darker pavement on both sides.
// Downsample on a metric grid to avoid letting the closest marking dominate.
function ridges({ data, width: w, height: h }, ray) {
  const planes = new Uint8Array(w * h);
  for (let i = 0; i < planes.length; i++) {
    const j = i * 4;
    planes[i] = (data[j] * 3 + data[j + 1] * 4 + data[j + 2]) >> 3;
  }
  const points = [],
    seen = new Set();
  const stride = Math.max(1, Math.round(Math.max(w, h) / 320));
  const d = Math.max(2, Math.round(Math.max(w, h) / 85));
  for (let y = 2 * d; y < h - 2 * d; y += stride) {
    for (let x = 2 * d; x < w - 2 * d; x += stride) {
      const i = y * w + x,
        v = planes[i];
      if (v < 92 || data[4 * i + 1] < v * 0.8 || data[4 * i] < v * 0.68) continue;
      let edge = false;
      for (const k of [d, d * w, 2 * d, 2 * d * w]) {
        if (v - Math.max(planes[i - k], planes[i + k]) < 29) continue;
        const s = k === d || k === d * 2 ? 1 : w;
        if (v < planes[i - s] || v <= planes[i + s]) continue;
        edge = true;
        break;
      }
      if (!edge) continue;
      const p = ray([x + 0.5, y + 0.5]);
      if (!p || len(...p) < 1.35 || len(...p) > 13.5) continue;
      const cell = Math.round(p[0] * 12) * 512 + Math.round(p[1] * 12);
      if (seen.has(cell)) continue;
      seen.add(cell);
      points.push(p);
      if (points.length > 850) return [];
    }
  }
  return points;
}

// Vote for distinct line segments on the ground, not for bright image pixels.
// Every peak must have at least one separated partner at plausible bay spacing.
// A row of identical stripes provides yaw but cannot identify a specific bay.
export function matchPaint(image, aspect, pos, pose, layout) {
  if (
    !image ||
    !layout?.geographic ||
    pos.accuracy > 12 ||
    Math.abs(pose.roll) > 30 ||
    pose.pitch > 8 ||
    pose.pitch < -58
  )
    return null;
  const { axes } = localFeatures(layout, pos);
  if (axes.length < 2) return null;
  let x = 0,
    y = 0;
  for (const { axis } of axes) {
    x += Math.cos(2 * axis * radians);
    y += Math.sin(2 * axis * radians);
  }
  if (len(x, y) < axes.length * 0.88) return null;
  const axis = Math.atan2(y, x) / 2;
  const width = axes.map((a) => a.width).sort((a, b) => a - b)[Math.floor(axes.length / 2)];
  const points = ridges(image, groundRay(image.width, image.height, aspect, pose));
  if (points.length < 20) return null;
  const binCount = 400;
  const votes = new Uint32Array(binCount),
    occ = new Uint32Array(binCount);
  const min = new Float32Array(binCount),
    max = new Float32Array(binCount);
  const scores = [];
  for (let yaw = -24; yaw <= 24; yaw++) {
    const a = axis - yaw * radians,
      c = Math.cos(a),
      s = Math.sin(a);
    votes.fill(0);
    occ.fill(0);
    min.fill(20);
    max.fill(-20);
    for (const [x, y] of points) {
      const n = -s * x + c * y,
        t = x * c + y * s;
      const k = Math.floor(n * 12) + 200;
      const bit = 1 << (Math.floor(t * 4) & 31);
      for (let b = k - 1; b <= k + 1; b++) {
        if (occ[b] & bit) continue;
        occ[b] |= bit;
        votes[b]++;
        min[b] = Math.min(t, min[b]);
        max[b] = Math.max(t, max[b]);
      }
    }
    const peaks = [];
    for (let b = 2; b < binCount - 2; b++) {
      if (
        votes[b] < 7 ||
        votes[b] < votes[b + 1] ||
        votes[b] <= votes[b - 1] ||
        max[b] - min[b] < 1.45 ||
        max[b] - min[b] > votes[b] * 0.55
      )
        continue;
      peaks.push(b);
    }
    let best = 0;
    for (const b of peaks)
      for (const k of peaks) {
        if (k <= b) continue;
        const delta = (k - b) / 12;
        if (Math.min(Math.abs(delta - width), Math.abs(delta - 2 * width)) > width * 0.22) continue;
        if (Math.min(max[b], max[k]) - Math.max(min[b], min[k]) < 1.1) continue;
        best = Math.max(best, Math.min(votes[b], votes[k]) + 0.35 * Math.max(votes[b], votes[k]));
      }
    scores.push({ yaw, score: best });
  }
  const peak = scores.reduce((a, b) => (a.score > b.score ? a : b));
  if (peak.score < 11 || Math.abs(peak.yaw) > 21) return null;
  let sum = 0,
    weighted = 0;
  for (const { yaw, score } of scores) {
    if (Math.abs(yaw - peak.yaw) > 6) {
      if (score > peak.score * 0.85) return null;
    } else if (score >= peak.score * 0.72) {
      sum += score;
      weighted += yaw * score;
    }
  }
  return { yaw: weighted / sum, source: "paint" };
}

// Require agreement across frames. A fix is temporary and is discarded
// when it expires, when GPS changes materially or when the user resets.
export function alignmentSession() {
  let last = null,
    current = null;
  const clear = () => {
    last = null;
    current = null;
  };
  const remember = (value, pos, now) => {
    current = { value, origin: [pos.x, pos.y], at: now };
    last = null;
  };
  const active = (pos, now) => {
    if (!current) return null;
    const corners = current.value.source !== "paint";
    if (
      now < current.at ||
      now - current.at > (corners ? 30000 : 10000) ||
      dist([pos.x, pos.y], current.origin) > (corners ? 2.5 : 5)
    ) {
      clear();
      return null;
    }
    return current.value;
  };
  return {
    clear,
    active,
    remember,
    observe(value, pos, now) {
      if (active(pos, now) && current.value.source !== "paint") return;
      if (
        value &&
        last &&
        now - last.at < 1600 &&
        Math.abs(last.yaw - value.yaw) < 3 &&
        dist(last.origin, [pos.x, pos.y]) < 1.5
      ) {
        remember({ ...value, yaw: (last.yaw + value.yaw) / 2 }, pos, now);
      } else last = value ? { ...value, at: now, origin: [pos.x, pos.y] } : null;
    },
  };
}

export function corrected(pos, pose, fix) {
  if (fix?.source === "sights") {
    const h = referenceHeading(pose, fix);
    if (h == null) return { pos, pose };
    return {
      // Retain OS accuracy for display and the coarse GPS warning. A checked
      // multi-point solution can guide closer than the GPS uncertainty circle.
      pos: { ...pos, x: fix.x, y: fix.y, visuallyLocated: true },
      pose: { ...pose, heading: angle(h + fix.yaw), pitch: pose.pitch + fix.tilt },
    };
  }
  return {
    pos: fix?.source === "corners" ? { ...pos, x: fix.x, y: fix.y } : pos,
    pose: fix ? { ...pose, heading: angle(pose.heading + fix.yaw) } : pose,
  };
}

// Match the CSS object-fit cover crop exactly. Only the raw rear camera is
// sampled. No canvas overlay, video storage, device IDs or network requests.
export function sampleVideo(video, w, h, maxEdge = 320) {
  if (!(video.videoWidth && video.videoHeight && w && h)) return null;
  const a = w / h,
    aspect = video.videoWidth / video.videoHeight;
  const image = document.createElement("canvas");
  const ratio = maxEdge / Math.max(w, h);
  image.width = Math.max(1, Math.round(w * ratio));
  image.height = Math.max(1, Math.round(h * ratio));
  const ctx = image.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  const sw = aspect > a ? video.videoHeight * a : video.videoWidth;
  const sh = sw / a;
  ctx.drawImage(
    video,
    (video.videoWidth - sw) / 2,
    (video.videoHeight - sh) / 2,
    sw,
    sh,
    0,
    0,
    image.width,
    image.height,
  );
  return { image, ctx, aspect };
}

// Map coordinates shared by the touch picker and the accessibility check in the simulation.
export function nearbyMap(pos, pose) {
  const yaw = pose.heading * radians;
  const map = ([x, y]) => {
    const a = x - pos.x,
      b = y - pos.y;
    return [
      180 + 13 * (a * Math.cos(yaw) + b * Math.sin(yaw)),
      276 - 13 * (a * Math.sin(yaw) - b * Math.cos(yaw)),
    ];
  };
  const selectable = (p) => {
    const [x, y] = map(p);
    return x >= 4 && x <= 356 && y >= 4 && y <= 311;
  };
  return { map, selectable };
}

// Repeating bay markings can pass all geometric residual tests one space over.
// Ask the user for an independent check before applying such a translation.
export function repeatedPair(matches, features) {
  if (matches.length !== 2) return false;
  const [a, b] = matches.map((m) => m.map),
    delta = relative(b, a);
  return features.some(({ p }) => {
    const shift = dist(p, a);
    return shift >= 1.6 && shift <= 6.5 && features.some(({ p: q }) => dist(relative(q, p), delta) < 0.25);
  });
}
