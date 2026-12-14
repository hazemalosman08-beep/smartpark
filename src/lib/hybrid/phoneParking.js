// Phone-based parking detection (drivers who allowed location and motion).
//
// From a stream of samples it decides when the driver parked or left, and
// spreads "which space?" over the nearby spaces. It never names one space
// from GPS alone: phone fixes are often 3-10 m off and a space is ~2.7 m
// wide, so the result is a probability per space, sharpened by
//   - the drive-to-walk moment (where the car stopped, not where the phone is now),
//   - the car's last heading (a car pulls into a space along its long axis),
//   - the engine's belief (nobody parks on top of a parked car),
//   - the driver's tap "I parked here" (that one is direct evidence).
//
// sample: { t (s), x, y (local m), acc (m, GPS accuracy), speed (m/s, may be null),
//           heading (deg, may be null), motion (accelerometer std, m/s^2, may be null),
//           bt (true/false/null: car Bluetooth connected) }

const DEG = Math.PI / 180;

export function classify(s) {
  if (s.bt === true && (s.speed ?? 0) > 1) return "driving";
  const v = s.speed;
  if (v != null && v > 3.5) return "driving";
  if (v != null && v > 0.6 && v <= 2.4 && (s.motion == null || s.motion > 0.8)) return "walking";
  if (v != null && v <= 0.6) return "still";
  return s.motion != null && s.motion > 1.2 ? "walking" : "still";
}

/**
 * Detector for one phone. onEvent({ type: "parked" | "left", t, at: {x, y},
 * acc, heading, why }) is called at most once per change.
 */
export function createParkDetector({ onEvent = () => {}, walkConfirmSec = 25, driveConfirmSec = 12 } = {}) {
  let mode = "unknown"; // "driving" | "parked"
  let lastDrive = null; // last sample while driving (or Bluetooth connected)
  let stop = []; // samples since the car stopped
  let walkSince = null, driveSince = null;
  let parkedAt = null;

  function push(s) {
    const c = classify(s);
    if (c === "driving") {
      lastDrive = s; stop = []; walkSince = null;
      driveSince ??= s.t;
      if (mode === "parked" && s.t - driveSince >= driveConfirmSec) {
        const near = parkedAt ? Math.hypot(s.x - parkedAt.x, s.y - parkedAt.y) : 0;
        mode = "driving";
        onEvent({ type: "left", t: s.t, at: parkedAt, near, why: s.bt ? "bluetooth + moving" : "driving again" });
      } else if (mode === "unknown" && s.t - driveSince >= driveConfirmSec) mode = "driving";
      return;
    }
    driveSince = null;
    if (mode !== "driving") return;
    stop.push(s);
    if (s.bt === false && lastDrive?.bt === true && !walkSince) walkSince = s.t; // car Bluetooth dropped
    if (c === "walking") walkSince ??= s.t;
    if (walkSince != null && s.t - walkSince >= walkConfirmSec) {
      // where the car stopped: the still samples before walking started, by accuracy
      const still = stop.filter((q) => q.t <= walkSince && classify(q) === "still");
      const use = still.length ? still : [lastDrive || s];
      let wx = 0, wy = 0, ws = 0;
      for (const q of use) { const w = 1 / Math.max(9, (q.acc || 8) ** 2); wx += q.x * w; wy += q.y * w; ws += w; }
      const acc = Math.max(3, Math.sqrt(1 / ws / Math.max(1, use.length)) * Math.sqrt(use.length));
      parkedAt = { x: wx / ws, y: wy / ws };
      mode = "parked";
      onEvent({ type: "parked", t: walkSince, at: parkedAt, acc, heading: lastDrive?.heading ?? null, why: s.bt === false ? "bluetooth off + walking" : "drove then walked" });
    }
  }
  return { push, get mode() { return mode; }, get parkedAt() { return parkedAt; } };
}

/**
 * P(this car is in space i) over the nearby spaces.
 * spaces: [{ id, x, y, angle (rad, long axis) }]; at/acc from a "parked" event;
 * pOccupied(id): engine belief BEFORE this car parked.
 * Returns [{ spaceId, prob }] (sums to <= 1; the rest: "none of these").
 */
export function spaceLikelihoods(spaces, { at, acc = 6, heading = null }, pOccupied = () => 0.5, { max = 8, outside = 0.05 } = {}) {
  const sigma = Math.max(3, acc);
  const reach = 3 * sigma + 3;
  const out = [];
  for (const s of spaces) {
    const d = Math.hypot(s.x - at.x, s.y - at.y);
    if (d > reach) continue;
    let w = Math.exp(-(d * d) / (2 * sigma * sigma));
    if (heading != null && s.angle != null) {
      const a = Math.abs(Math.cos(heading * DEG - s.angle)); // 1: along the space's axis
      w *= 0.4 + 0.6 * a;
    }
    w *= 1 - pOccupied(s.id) * 0.95; // a space already taken can't be it (unless the camera was wrong)
    out.push({ spaceId: s.id, w });
  }
  const sum = out.reduce((a, c) => a + c.w, 0);
  if (!sum) return [];
  return out.sort((a, b) => b.w - a.w).slice(0, max).map((c) => ({ spaceId: c.spaceId, prob: (c.w / sum) * (1 - outside) }));
}
