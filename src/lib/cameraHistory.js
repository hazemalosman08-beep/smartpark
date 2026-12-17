import { availability } from "./availability.js";

// One snapshot per 5 minutes per lot, held locally. No pictures or vehicle IDs.
const KEY = "smartpark.cameraHistory.v1";
const BUCKET = 300000;
const DAY = 24 * 3600000;
const last = new Map();
function history(now, storage) {
  const samples = JSON.parse(storage.getItem(KEY) || "[]");
  return Array.isArray(samples) ? samples.filter(s => s?.at > now - DAY && s.at <= now) : [];
}
export function recordOccupancy(feed, now = Date.now(), storage) {
  const info = availability(feed, now);
  if (info.simulated || info.state !== "live" || !feed.id || !(feed.camera || feed.cameraLot)) return;
  const at = info.at;
  const bucket = Math.floor(at / BUCKET);
  if (last.get(feed.id) === bucket) return;
  const taken = feed.reading.occupied;
  if (!Number.isInteger(taken) || taken < 0 || taken + info.free > info.total) return;
  try {
    const store = storage || localStorage;
    const samples = history(now, store);
    if (!samples.some(s => s.id === feed.id && Math.floor(s.at / BUCKET) === bucket)) {
      samples.push({ id: feed.id, at, taken, known: taken + info.free });
      store.setItem(KEY, JSON.stringify(samples.slice(-15000)));
    }
    last.set(feed.id, bucket);
  } catch { /* Optional telemetry never blocks camera operation. */ }
}
export function occupancyHours(ids, now = Date.now(), storage) {
  const hour = 3600000;
  const start = (Math.floor(now / hour) - 23) * hour;
  const data = Array.from({length:24}, (_,i) => ({ at: start + i*hour, taken: 0, known: 0 }));
  try {
    for (const s of history(now, storage || localStorage)) {
      const h = data[Math.floor((s.at-start)/hour)];
      if (h && ids.includes(s.id)) { h.taken += s.taken; h.known += s.known; }
    }
  } catch { /* unavailable storage is a gap */ }
  return data.map(h => ({ at: h.at, percent: h.known ? Math.round(100*h.taken/h.known) : null }));
}
