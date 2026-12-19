// Live feeds on a campus: the complex's staff attach a camera to a parking
// lot of the 3D map. The camera is set up like any SmartPark camera (its
// lot mapped space by space in the Camera tab); its readings give that
// lot's free spaces on the Campus map.
//
// Kept on this device (not cleared when the app starts clean). For now one
// camera runs at a time in this browser; the others show their last reading
// until it is too old. (A SmartPark server running every camera comes later.)
import { pictureStore } from "./photoStore.js";

const KEY = "smartpark-campus-feeds-v1";
import { availability } from "./availability.js";
export { READING_MAX_AGE_MS } from "./availability.js";
export const feedPictures = pictureStore("smartpark-feeds");

export function loadFeeds() {
  try { const v = JSON.parse(localStorage.getItem(KEY) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; }
}
export function saveFeeds(feeds) {
  try { localStorage.setItem(KEY, JSON.stringify(feeds)); } catch { /* storage full or blocked */ }
}

/** One key per place (its name and where it is), so feeds stay with it. */
export function placeKey(osm) {
  const b = osm?.bounds;
  if (!b) return osm?.name || "";
  return `${osm.name || ""}@${((b.minlat + b.maxlat) / 2).toFixed(3)},${((b.minlon + b.maxlon) / 2).toFixed(3)}`;
}

export function newFeed(osm, lot) {
  return {
    id: `feed-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    place: placeKey(osm), placeName: osm.name || "", lotId: lot.id, lotName: lot.name || "",
    calibration: null, reading: null, createdAt: new Date().toISOString(),
  };
}

/**
 * A reading from the camera's space statuses (Map stallId -> { status }):
 * free / occupied / unknown counts over the mapped spaces.
 */
export function readingFrom(calibration, statuses, at = Date.now()) {
  const stalls = calibration?.stalls || [];
  let occupied = 0, unknown = 0;
  for (const s of stalls) {
    const st = statuses?.get(s.id)?.status;
    if (st === "occupied") occupied += 1;
    else if (st !== "free") unknown += 1;
  }
  // Each space's status too (o / f / u), for the lot's own 3D view.
  const spaces = stalls.map((s) => [s.id, ({ occupied: "o", free: "f" })[statuses?.get(s.id)?.status] || "u"]);
  return { at, total: stalls.length, occupied, unknown, free: stalls.length - occupied - unknown, spaces };
}

/** A reading rebuilt from its per-space statuses ([[id, "o"|"f"|"u"]...]), as fetched from the server. */
export function readingFromSpaces(spaces, at, online = true) {
  let occupied = 0, free = 0;
  for (const [, c] of spaces || []) { if (c === "o") occupied += 1; else if (c === "f") free += 1; }
  const total = (spaces || []).length;
  return { at, total, occupied, free, unknown: total - occupied - free, spaces: spaces || [], ...(online === false ? { online: false } : {}) };
}

/**
 * Feeds of one place -> occupancy per lot (as the Campus map shows it):
 * Map lotId -> { free, total, live: true, at, stale }.
 */
export function feedOccupancy(feeds, key, now = Date.now()) {
  const out = new Map();
  for (const f of feeds) {
    if (f.place !== key || !f.reading?.total) continue;
    const info = availability(f, now);
    out.set(f.lotId, { ...info, unknownCount: info.stale ? info.total : f.reading.unknown, live: info.state === "live", feedId: f.id });
  }
  return out;
}

/** A feed's per-space statuses as the lot views read them: Map id -> { status }. */
export function feedStatuses(feed) {
  const m = new Map();
  for (const [id, c] of feed?.reading?.spaces || []) m.set(id, { status: c === "o" ? "occupied" : c === "f" ? "free" : "unknown", confidence: 1, vehicle_id: "" });
  return m;
}

/**
 * The camera's space statuses carried onto the satellite picture's spaces
 * through the link (camera % -> satellite %, 4+ matched ground points):
 * each camera space lands at a point on the satellite picture; the
 * satellite space there (or the nearest one close by) takes its status.
 * Satellite spaces no camera space lands in are "unknown".
 */
export function mapToAerial(aerialCal, cameraCal, link, statuses) {
  const out = new Map();
  const H = link?.H;
  const aerial = aerialCal?.stalls || [];
  if (!H || !aerial.length) return out;
  const centre = (poly) => ({ x: poly.reduce((s, p) => s + p.x, 0) / poly.length, y: poly.reduce((s, p) => s + p.y, 0) / poly.length });
  const inside = (p, poly) => {
    let r = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
      const a = poly[i], b = poly[j];
      if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) r = !r;
    }
    return r;
  };
  const ac = aerial.map((s) => centre(s.poly));
  const sizes = aerial.map((s) => Math.hypot(s.poly[1].x - s.poly[0].x, s.poly[1].y - s.poly[0].y)).sort((a, b) => a - b);
  const near = (sizes[Math.floor(sizes.length / 2)] || 2) * 0.9;
  for (const cs of cameraCal?.stalls || []) {
    const c = centre(cs.poly);
    const w = H[6] * c.x + H[7] * c.y + H[8];
    if (Math.abs(w) < 1e-9) continue;
    const p = { x: (H[0] * c.x + H[1] * c.y + H[2]) / w, y: (H[3] * c.x + H[4] * c.y + H[5]) / w };
    let k = aerial.findIndex((s) => inside(p, s.poly));
    if (k < 0) {
      let best = Infinity;
      ac.forEach((q, i) => { const d = Math.hypot(q.x - p.x, q.y - p.y); if (d < best && d < near) { best = d; k = i; } });
    }
    if (k < 0) continue;
    const st = statuses?.get(cs.id)?.status;
    const previous = out.get(aerial[k].id);
    const locked = previous?.locked || statuses?.get(cs.id)?.locked;
    // A second camera polygon must never turn a locked bay into an offer.
    const status = previous?.status === "occupied" || st === "occupied" ? "occupied" :
      locked ? "unknown" : previous?.status === "free" || st === "free" ? "free" : "unknown";
    out.set(aerial[k].id, { status, confidence: status === "unknown" ? 0 : 1, vehicle_id: "", ...(locked ? {locked:true} : {}) });
  }
  return out;
}

/**
 * A lot built by hand with no camera yet: made-up occupancy, so its guide
 * can be tried. Shown as DEMO everywhere; replaced by a camera's readings.
 */
export function demoFeed(feed, rand = Math.random) {
  const statuses = new Map((feed.calibration?.stalls || []).map((s) => [s.id, { status: rand() < 0.55 ? "occupied" : "free" }]));
  return { ...feed, demo: true, statuses, reading: readingFrom(feed.calibration, statuses) };
}
export function stepDemoFeed(feed, rand = Math.random) {
  const statuses = new Map(feed.statuses);
  const ids = [...statuses.keys()];
  for (let i = 0; i < Math.min(3, ids.length); i += 1) {
    const id = ids[Math.floor(rand() * ids.length)];
    statuses.set(id, { status: statuses.get(id).status === "occupied" ? "free" : "occupied" });
  }
  return { ...feed, statuses, reading: readingFrom(feed.calibration, statuses) };
}
