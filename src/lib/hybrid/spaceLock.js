// Milliseconds. Occupancy memory is independent of a driver's temporary hold.
// Unknown, old or absent observations can never release a space. Even a
// matched gate exit may have been followed by another vehicle taking the bay.
export function updateLock(lock, event, at) {
  if (!Number.isFinite(at) || (lock && at <= lock.at)) return lock;
  if (event === "taken") return { at, checking: false, emptyAt: null };
  if (!lock) return null;
  if (event === "exit") return { at, checking: true, emptyAt: null };
  if (event !== "clear") return { ...lock, at, emptyAt: null, count: 0 };
  // Count separate inspections, never a burst of adjacent frames. A missed exit
  // or internal move requires extra evidence. Each inspection expires after 45 s.
  const gap = lock.emptyAt == null ? Infinity : at - lock.emptyAt;
  if (gap < 1000) return { ...lock, at };
  const count = gap > 45000 ? 1 : (lock.count || 0) + 1;
  if (count >= (lock.checking ? 2 : 3)) return null;
  return { ...lock, at, emptyAt: at, count };
}

// Staff camera adapter. The caller supplies positive visual evidence, never
// a missing detection. Only locally observed parking can create a lock.
export function createViewMemory() {
  const locks = new Map(),
    keys = new Map();
  let last = -Infinity;
  function matchedExit(spaceId, at) {
    if (!locks.has(spaceId)) return;
    locks.set(spaceId, updateLock(locks.get(spaceId), "exit", at));
  }
  function apply(
    stalls,
    readings,
    at,
    { away = false, parked = new Set(), clear = new Set(), unseen = new Set() } = {},
  ) {
    const out = new Map();
    const ids = new Set(stalls.map((s) => s.id));
    for (const id of keys.keys())
      if (!ids.has(id)) {
        keys.delete(id);
        locks.delete(id);
      }
    for (const stall of stalls) {
      const id = stall.id,
        shape = JSON.stringify(stall.poly);
      if (keys.get(id) !== shape) {
        locks.delete(id);
        keys.set(id, shape);
      }
      const st = readings.get(id);
      let lock = locks.get(id);
      const hidden = away || unseen.has(id) || at <= last;
      const seen = !hidden && parked.has(id);
      const empty = !hidden && st?.status === "free" && !st.changing && clear.has(id);
      if (at > last) {
        if (seen || (!hidden && lock && st?.status === "occupied" && !lock.checking))
          lock = updateLock(lock, "taken", at);
        else if (
          lock &&
          (hidden || empty || !st || st.status === "unknown" || st.changing || st.status === "occupied")
        )
          lock = updateLock(lock, empty ? "clear" : "unseen", at);
        if (lock) locks.set(id, lock);
        else locks.delete(id);
      }
      if (lock && (!seen || st?.status !== "occupied")) {
        // Remembered occupancy isn't a fresh camera sighting. Publish unknown
        // so it stays unavailable and cannot count as new tracking evidence.
        out.set(id, { status: "unknown", locked: true, checking: lock.checking, confidence: 0, vehicle_id: "" });
      } else if (hidden || !st) out.set(id, { status: "unknown", confidence: 0, vehicle_id: "" });
      else out.set(id, st);
    }
    last = Math.max(last, at);
    return out;
  }
  return { apply, matchedExit };
}

// The first reported PTZ pose must be the calibrated view. Some browsers
// expose no pose. In that case the operator marks the view away manually.
export function createPoseGuard() {
  let anchor = null,
    returned = null;
  return (settings, now) => {
    if (!anchor) {
      const keys = ["pan", "tilt", "zoom"].filter((k) => Number.isFinite(settings?.[k]));
      if (!keys.length) return false;
      anchor = keys.map((k) => [k, settings[k]]);
    }
    if (anchor.some(([k, n]) => settings?.[k] !== n)) {
      returned = null;
      return true;
    }
    if (returned === null) returned = now;
    return now - returned < 1000;
  };
}
