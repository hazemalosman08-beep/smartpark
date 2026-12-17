// A count has one lifetime everywhere. A missing observation is never a free bay.
export const LIVE_MS = 15_000;
export const READING_MAX_AGE_MS = 60_000;

export function availability(feed, now = Date.now(), maxAge = READING_MAX_AGE_MS) {
  const r = feed?.reading;
  const simulated = Boolean(feed?.demo || feed?.test);
  const disconnected = feed?.online === false || feed?.camera?.online === false || r?.online === false;
  const age = Number.isFinite(r?.at) && r.at > 0 ? now - r.at : Infinity;
  const valid = Number.isInteger(r?.total) && r.total > 0 && Number.isInteger(r.free) && r.free >= 0 && r.free <= r.total;
  const state = simulated && valid ? (feed.test ? "test" : "demo")
    : disconnected ? "offline"
    : !valid || age < -5000 || age > maxAge || r.unknown === r.total ? "unverified"
    : age < LIVE_MS ? "live" : "recent";
  const stale = state === "offline" || state === "unverified";
  const label = { offline: "Camera offline", unverified: "Availability unverified", live: "Live", recent: "Recently updated", test: "TEST", demo: "DEMO" }[state];
  return { state, label, stale, free: stale ? null : r.free, total: r?.total || 0, at: r?.at, simulated };
}

export function availabilityText(info, compact = false) {
  if (!info) return "Occupancy unknown";
  if (info.stale) return info.label;
  const label = compact && info.state === "recent" ? "Recent" : info.label;
  return label + " · " + info.free + " of " + info.total + " free";
}

export const restrictions = {
  private: "Private", no: "Restricted", permit: "Permit required", customers: "Customers only",
  residents: "Residents only", employees: "Employees only", members: "Members only", delivery: "Delivery only",
};
export const restriction = lot => Object.hasOwn(restrictions, lot?.access) ? restrictions[lot.access] : null;
export const stillPermitted = (lot, permits) => !restriction(lot) ||
  (lot.access !== "no" && permits[lot.id] === lot.access);

// Walk distance breaks ties between lots supported by equally fresh evidence.
export function rankParking(nearby, readings, permits = {}) {
  const rank = ({lot}) => {
    const a = readings.get(lot.id);
    if (!stillPermitted(lot, permits) || (a && !a.stale && a.free === 0)) return Infinity;
    if (!a || a.stale || a.simulated) return 2;
    return a.state === "live" ? 0 : 1;
  };
  return nearby.filter(x => Number.isFinite(rank(x))).sort((a,b) => rank(a) - rank(b) || a.d - b.d);
}

export function arrivalHint(hasFix, canNotify) {
  if (!hasFix) return "Location unavailable. Tap “I’m here” when you arrive.";
  return canNotify ? "Keep SmartPark open for automatic arrival."
    : "Alerts are off. Keep SmartPark open or tap “I’m here”.";
}
