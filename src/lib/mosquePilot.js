import { offset } from "./finder.js";
import { mosque, mosqueAccess, front, east } from "./world/lotLinks.js";
import { distM } from "./world/worldHost.js";

// Local metres, east and south of the mapped mosque. The section outlines
// are approximate envelopes from the existing site sketch, never stalls.
export const zones = [
  { id: "front", name: "Front lot", gate: mosqueAccess.find((g) => g.id === front), box: [-49, -54, 144, 35] },
  { id: "east", name: "East lot", gate: mosqueAccess.find((g) => g.id === east), box: [102, -58, 90, 61] },
];
export const labels = { available: "Available", filling: "Filling up", full: "Full" };
export const toLocal = (point) => offset(mosque.centre, point);
export const toGeo = ([x, y]) => [
  mosque.centre[0] + x / (111320 * Math.cos((mosque.centre[1] * Math.PI) / 180)),
  mosque.centre[1] - y / 110540,
];
export function sectionAt(point) {
  const [x, y] = toLocal(point);
  return zones.find(({ box: [l, t, w, h] }) => x >= l && x <= l + w && y >= t && y <= t + h);
}

// Never carry a last-known status across a network outage or a sleeping tab.
// Use server time plus elapsed time on the phone, independent of clock skew.
export function readBoard(data, time) {
  const age = time - data?.received;
  const fresh = data && Number.isFinite(age) && age >= 0 && age < 65_000;
  const now = fresh ? data.now + age : 0;
  const areas = zones.map((zone) => {
    const s = fresh && data.sections[zone.id];
    const report = s?.report?.until > now && s.report.at <= now ? s.report : null;
    return {
      ...zone,
      status: report?.status,
      minutes: report ? Math.floor((now - report.at) / 60000) : null,
      recentExit: s?.leftUntil > now,
      usual: s?.usual,
      parked: s?.parked || 0,
      arrivals: s?.arrivals || 0,
    };
  });
  // Reports from staff always take precedence. Sparse check-ins cannot tell
  // us how full a section is. A known full area is never recommended.
  const score = (a) =>
    a.status === "available"
      ? 0
      : a.status === "filling"
        ? 1
        : a.recentExit
          ? 2
          : a.usual?.status === "available"
            ? 3
            : a.usual?.status === "full"
              ? 5
              : 4;
  const best = areas.filter((a) => a.status !== "full").sort((a, b) => score(a) - score(b))[0];
  return { areas, best, fresh: !!fresh };
}

export function describe(a) {
  if (a.status) return "Staff · " + (a.minutes ? a.minutes + " min ago" : "just now");
  if (a.recentExit) return "Recent departure";
  if (a.usual) return "Usually " + labels[a.usual.status].toLowerCase() + " now";
  return "No staff update";
}
export function checkedPosition(fix, now = Date.now()) {
  const c = fix?.coords;
  const point = [c?.longitude, c?.latitude];
  if (
    !Number.isFinite(fix?.timestamp) ||
    Math.abs(now - fix.timestamp) > 10000 ||
    !point.every(Number.isFinite) ||
    Math.abs(point[0]) > 180 ||
    Math.abs(point[1]) > 90 ||
    !(c.accuracy > 0 && c.accuracy <= 18)
  )
    return null;
  return { point, at: fix.timestamp, accuracy: Math.ceil(c.accuracy), speed: c.speed };
}

// Foreground, opted-in, single trip. Require movement at driving speed,
// a stable stop in a section and walking away before saving the stopped fix.
export function parkingWatch() {
  let drive = 0,
    last = 0,
    stopped,
    steady = false,
    walking = 0;
  return (fix, now) => {
    const p = checkedPosition(fix, now);
    if (!p || p.accuracy > 10 || !Number.isFinite(p.speed) || p.speed < 0 || p.at <= last) return null;
    if (p.at - last > 20000) {
      drive = 0;
      stopped = null;
      steady = false;
    }
    last = p.at;
    if (p.speed >= 3.5 && distM(p.point, mosque.centre) < 500) {
      drive = p.at;
      stopped = null;
      steady = false;
    }
    if (!drive || p.at - drive > 180000) return null;
    const walk = steady && p.speed >= 0.6 && p.speed <= 2.1;
    walking = walk ? walking || p.at : 0;
    const distance = steady && distM(stopped.point, p.point);
    if (
      walk &&
      p.at - walking >= 4000 &&
      distance >= Math.max(13, p.accuracy + stopped.accuracy) &&
      distance < 60
    ) {
      drive = 0;
      return stopped;
    }
    if (p.speed > 2.1 || (!steady && p.speed > 0.5)) {
      stopped = null;
      steady = false;
    }
    if (!steady && p.speed <= 0.5 && sectionAt(p.point)) {
      if (!stopped || distM(stopped.point, p.point) > 7) stopped = p;
      if (p.at - stopped.at >= 20000) steady = true;
    }
    return null;
  };
}
