// Staff overview: every lot of the place in one table, with what it knows
// right now and what needs fixing. Built from the lots' own data (not from
// where the staff member is standing), so it works from an office too.
//
// The arrivals chart uses check-in history (per lot, per hour, 28 days),
// so "busy times" means when drivers who check in arrive, not every car.
import { availability, READING_MAX_AGE_MS } from "./availability.js";
import { feedStatuses } from "./campusFeeds.js";
import { withCheckins } from "./checkins.js";

/** Where a lot's spaces and their status come from. */
export function lotSource(f) {
  if (f.estimated) return { key: "estimated", label: "Estimated from the map" };
  if (f.camera || f.cameraLot) return { key: "camera", label: "Camera" };
  if (f.calibration?.imageRights) return { key: "photo", label: "Aerial photo" };
  if (f.handBuilt) return { key: "hand", label: f.builtIn ? "Built by hand (in the app)" : "Built by hand" };
  return { key: "other", label: "Other" };
}

const ago = (ms) => (ms < 90 * 60 * 1000 ? `${Math.round(ms / 60000)} min` : `${Math.round(ms / 3600000)} h`);

/**
 * One row per lot.
 *  feeds: the place's lots (as the map uses them, demo cars included)
 *  checkins: { feedId: { spaceId: { at } } }
 */
export function overviewRows(feeds, checkins = {}, now = Date.now()) {
  return feeds.filter((f) => f.id !== "test-feed").map((f) => {
    const src = lotSource(f);
    const stalls = f.calibration?.stalls || [];
    const own = checkins[f.id] || {};
    // A camera's live reading counts; made-up demo cars do not (real check-ins replace them).
    const health = src.key === "camera" ? availability(f, now) : null;
    const live = health && !health.stale && !health.simulated ? feedStatuses(f) : new Map();
    const statuses = withCheckins(live, own);
    let free = 0, taken = 0;
    for (const st of stalls) {
      const s = statuses.get(st.id)?.status;
      if (s === "free") free += 1;
      else if (s === "occupied") taken += 1;
    }
    const checkedIn = stalls.filter((st) => own[st.id]).length;
    const problems = [];
    if (src.key === "estimated") problems.push("Spaces are a guess from the map: add a drone photo or build it by hand");
    if (src.key === "photo" && !f.auto) problems.push("Not lined up yet: tap its 2 top corners on the map");
    if (src.key === "camera") {
      const age = f.reading?.at ? now - f.reading.at : Infinity;
      if (health.state === "offline") problems.push("Camera offline");
      else if (age > READING_MAX_AGE_MS || age < -5000) problems.push(Number.isFinite(age) ? `Camera silent for ${ago(age)}` : "Camera has not sent a reading");
    }
    if (f.demo) problems.push("Showing made-up demo cars (Preview with cameras is on)");
    const c = f.calibration || {};
    const entrances = (c.entrances?.length || 0) + (!c.entrances?.length && c.entrance ? 1 : 0);
    if (src.key !== "estimated" && !entrances) problems.push("No entrance set: drivers are routed to the lot's edge");
    return {
      feedId: f.id, lotId: f.lotId, name: f.lotName || "Parking lot", source: src, health,
      spaces: stalls.length, free, taken, unknown: stalls.length - free - taken, checkedIn, problems,
    };
  }).sort((a, b) => b.problems.length - a.problems.length || a.name.localeCompare(b.name));
}

/** Totals for the tiles at the top. */
export function overviewTotals(rows) {
  const t = { lots: rows.length, spaces: 0, free: 0, taken: 0, checkedIn: 0, needWork: 0, bySource: {} };
  for (const r of rows) {
    t.spaces += r.spaces; t.free += r.free; t.taken += r.taken; t.checkedIn += r.checkedIn;
    if (r.problems.length) t.needWork += 1;
    t.bySource[r.source.key] = (t.bySource[r.source.key] || 0) + 1;
  }
  return t;
}

const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
const hourLabel = (h) => `${(h % 12) || 12}${h < 12 ? "am" : "pm"}`;

/**
 * Busy times from check-in history ({ feedId: { utcHour: n } }), in the
 * phone's own time zone (offsetMin: minutes to add to UTC, e.g. -300 for New York).
 * Returns { byHour: [24 averages per day], days, total, perLot: { feedId: { total, busiest } } }.
 */
export function busyTimes(history, now = Date.now(), offsetMin = -new Date(now).getTimezoneOffset()) {
  const nowHour = Math.floor(now / 3600_000);
  const byHour = new Array(24).fill(0);
  const perLot = {};
  let first = nowHour, total = 0;
  for (const [feedId, hours] of Object.entries(history || {})) {
    const week = new Map(); // "day-hour" -> arrivals
    let lotTotal = 0;
    for (const [h, n] of Object.entries(hours || {})) {
      const hr = Number(h);
      if (!Number.isFinite(hr) || !n) continue;
      first = Math.min(first, hr);
      const local = new Date((hr * 60 + offsetMin) * 60_000);
      const hod = local.getUTCHours(), k = `${local.getUTCDay()}-${hod}`;
      byHour[hod] += n; lotTotal += n;
      week.set(k, (week.get(k) || 0) + n);
    }
    total += lotTotal;
    let best = null;
    for (const [k, n] of week) if (!best || n > best.n) best = { k, n };
    perLot[feedId] = { total: lotTotal, busiest: best ? (() => { const [d, h] = best.k.split("-").map(Number); return `${DAYS[d]} ${hourLabel(h)}–${hourLabel((h + 1) % 24)}`; })() : null };
  }
  const days = Math.max(1, Math.ceil((nowHour - first + 1) / 24));
  return { byHour: byHour.map((n) => n / days), days, total, perLot };
}
