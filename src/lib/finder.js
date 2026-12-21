// All saved geometry is relative to the car in metres, east and south.
// Keep only outlines, never camera readings, other vehicles or their IDs.
export const radians = Math.PI / 180;
export const angle = (d) => ((((d + 180) % 360) + 360) % 360) - 180;
export const geoPoint = (p) =>
  Array.isArray(p) &&
  Number.isFinite(p[0]) &&
  Math.abs(p[0]) <= 180 &&
  Number.isFinite(p[1]) &&
  Math.abs(p[1]) <= 90;
export function offset(origin, point) {
  if (!geoPoint(origin) || !geoPoint(point)) return [NaN, NaN];
  return [angle(point[0] - origin[0]) * 111320 * Math.cos(origin[1] * radians), (origin[1] - point[1]) * 110540];
}
export function lotMemory(lot, stall, project = null) {
  const origin = stall?.centroid;
  if (!origin) return null;
  const anchor = project?.(origin);
  if (!lot.stalls?.length || !lot.stalls.every((s) => s.poly?.length >= 3)) return null;
  const m = lot.metersPerUnit || 1;
  const east = geoPoint(anchor) ? offset(anchor, project({ x: origin.x + 1, y: origin.y })) : [m, 0];
  const south = geoPoint(anchor) ? offset(anchor, project({ x: origin.x, y: origin.y + 1 })) : [0, m];
  if (![...east, ...south].every(Number.isFinite)) return null;
  const frame = [origin.x, origin.y, ...east, ...south];
  const rows = lot.stalls.map((s) => s.poly.map((p) => inFrame(frame, [p.x, p.y])));
  return {
    frame,
    rows,
    labels: lot.stalls.map((s) => String(s.label ?? "").slice(0, 20)),
    target: lot.stalls.findIndex((s) => s.id === stall.id),
    geographic: geoPoint(anchor),
    buildings: (lot.footprints || []).map((f) => f.points.map((p) => inFrame(frame, [p.x, p.y]))),
  };
}
export function inFrame([x, y, a, b, c, d], [px, py]) {
  return [
    Math.round(((px - x) * a + (py - y) * c) * 100) / 100,
    Math.round(((px - x) * b + (py - y) * d) * 100) / 100,
  ];
}
export function cameraPose(e, simulation = false, screenAngle = 0) {
  const ios = Number.isFinite(e.webkitCompassHeading);
  if (ios && (e.webkitCompassAccuracy < 0 || e.webkitCompassAccuracy > 30)) return null;
  if (
    !ios &&
    (!Number.isFinite(e.alpha) || (!simulation && !e.absolute && e.type !== "deviceorientationabsolute"))
  )
    return null;
  if (!Number.isFinite(e.beta) || !Number.isFinite(e.gamma)) return null;
  const b = e.beta * radians,
    g = e.gamma * radians;
  const up = Math.cos(b) * Math.cos(g);
  // Project the phone's rear camera (-Z) onto the horizontal plane.
  if (Math.abs(up) > 0.95) return null;
  const heading = ios
    ? e.webkitCompassHeading
    : -e.alpha + Math.atan2(-Math.sin(g), Math.sin(b) * Math.cos(g)) / radians;
  const roll = angle(Math.atan2(-Math.cos(b) * Math.sin(g), Math.sin(b)) / radians + screenAngle);
  return {
    heading: angle(heading),
    pitch: Math.asin(-up) / radians,
    roll,
    accuracy: ios ? e.webkitCompassAccuracy : null,
  };
}
export function cameraFix(target, fix, now) {
  const c = fix?.coords;
  if (
    !geoPoint(target) ||
    !geoPoint([c?.longitude, c?.latitude]) ||
    !(c.accuracy > 0 && c.accuracy <= 25) ||
    !Number.isFinite(fix.timestamp) ||
    now - fix.timestamp > 12000 ||
    fix.timestamp > now + 1000
  )
    return null;
  const [x, y] = offset(target, [c.longitude, c.latitude]);
  return { x, y, accuracy: c.accuracy };
}
export function bearingToCar(pos) {
  return Math.atan2(-pos.x, pos.y) / radians;
}
export function aim(pos, pose) {
  const distance = Math.hypot(pos.x, pos.y),
    delta = angle(bearingToCar(pos) - pose.heading);
  const near = distance <= (pos.visuallyLocated ? 3 : Math.max(3, pos.accuracy));
  const coarse = pos.accuracy > 8 || pose.accuracy > 20;
  return { distance, delta, near, coarse, showRows: !near && !coarse && distance < 180 };
}

// Camera-space clipping prevents bays behind the viewer from flipping onto the image.
export function lens(w, h, position, pose, aspect) {
  const yaw = pose.heading * radians,
    pitch = pose.pitch * radians,
    roll = pose.roll * radians;
  const cs = Math.cos(yaw),
    sn = Math.sin(yaw),
    cp = Math.cos(pitch),
    sp = Math.sin(pitch),
    cr = Math.cos(roll),
    sr = Math.sin(roll);
  // Estimate a 67 degree field of view along the long edge, including object-fit cover.
  const f = (Math.max(w, h * aspect) * Math.max(1, 1 / aspect)) / (2 * Math.tan(33.5 * radians));
  const camera = ([east, south], height = 0) => {
    const x = east - position.x,
      y = south - position.y,
      z = height - 1.5;
    const right = x * cs + y * sn,
      forward = x * sn - y * cs,
      up = z * cp - forward * sp;
    return [right * cr + up * sr, up * cr - right * sr, forward * cp + z * sp];
  };
  const screen = ([x, y, z]) => [w / 2 + (f * x) / z, h / 2 - (f * y) / z];
  const point = (p, height = 0) => {
    const q = camera(p, height);
    return q[2] > 0.4 ? screen(q) : null;
  };
  const polygon = (points) => {
    const vs = points.map((p) => camera(p)),
      out = [];
    let a = vs.at(-1);
    for (const b of vs) {
      if (a[2] > 0.4 !== b[2] > 0.4) {
        const k = (0.4 - a[2]) / (b[2] - a[2]);
        out.push(screen([a[0] + k * (b[0] - a[0]), a[1] + k * (b[1] - a[1]), 0.4]));
      }
      if (b[2] > 0.4) out.push(screen(b));
      a = b;
    }
    return out;
  };
  return { point, polygon };
}
