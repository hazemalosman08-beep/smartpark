import { feedStatuses } from "./campusFeeds.js";
import { availability } from "./availability.js";
import { withCheckins } from "./checkins.js";

export function cameraCoverage(feed, checkins, now) {
  const camera = !!(feed.camera || feed.cameraLot) && !feed.demo && !feed.test && !feed.estimated;
  const reading = availability(feed, now);
  const data = camera && !reading.stale ? feedStatuses(feed) : new Map();
  const combined = withCheckins(data, checkins);
  return (feed.calibration?.stalls || []).map((s) => ({
    ...s,
    status: combined.get(s.id)?.status || "unknown",
    observed: ["free", "occupied"].includes(data.get(s.id)?.status),
  }));
}

export function urgency(row) {
  if (row.health?.state === "offline") return 5;
  if (row.health?.stale) return 4;
  if (row.health && row.unknown) return 3;
  if (row.problems.length) return 2;
  return 0;
}

// Compare the next whole hours against matching local weekdays across the
// recorded window. Sparse history is withheld. Zero-check-in hours count.
export function forecast(history, now, count = 6) {
  if (!history) return [];
  const hour = 3600000,
    end = Math.floor(now / hour);
  const hourly = new Map();
  let first = end;
  for (const hours of Object.values(history))
    for (const [key, n] of Object.entries(hours || {})) {
      const at = Number(key);
      if (!Number.isInteger(at) || at >= end || at < end - 28 * 24 || !Number.isInteger(n) || n < 0) continue;
      first = Math.min(first, at);
      hourly.set(at, (hourly.get(at) || 0) + n);
    }
  return Array.from({ length: count }, (_, i) => {
    const at = (end + 1 + i) * hour,
      target = new Date(at);
    let total = 0,
      samples = 0;
    for (let h = first + 1; h < end; h++) {
      const local = new Date(h * hour);
      if (local.getDay() !== target.getDay() || local.getHours() !== target.getHours()) continue;
      samples++;
      total += hourly.get(h) || 0;
    }
    return { at, samples, expected: samples >= 2 ? total / samples : null };
  });
}
