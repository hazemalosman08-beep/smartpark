// Staff overview: every lot of the place in one table, with what it knows
// right now and what needs fixing. Built from the lots' own data (not from
// where the staff member is standing), so it works from an office too.
//
// Only "now": how full lots get over the day needs readings stored over time,
// which the app does not record yet.
import { feedStatuses, READING_MAX_AGE_MS } from "./campusFeeds.js";
import { withCheckins } from "./checkins.js";

/** Where a lot's spaces and their status come from. */
export function lotSource(f) {
  if (f.estimated) return { key: "estimated", label: "Estimated from the map" };
  if (f.camera) return { key: "camera", label: "Camera" };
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
    const live = src.key === "camera" ? feedStatuses(f) : new Map();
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
      if (age > READING_MAX_AGE_MS) problems.push(Number.isFinite(age) ? `Camera silent for ${ago(age)}` : "Camera has not sent a reading");
    }
    if (f.demo) problems.push("Shows made-up demo cars until a camera or check-ins replace them");
    const c = f.calibration || {};
    const entrances = (c.entrances?.length || 0) + (!c.entrances?.length && c.entrance ? 1 : 0);
    if (src.key !== "estimated" && !entrances) problems.push("No entrance set: drivers are routed to the lot's edge");
    return {
      feedId: f.id, lotId: f.lotId, name: f.lotName || "Parking lot", source: src,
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
