// "Remember where I parked": one parked car on this device (localStorage
// only, nothing is sent anywhere), and each place's usual lot (the lot the
// driver last parked in there), for "Your usual lot" when the place opens.
const KEY = "smartpark-parked-v1";
const USUAL = "smartpark-usual-lots-v1";

const read = (key, storage) => { try { return JSON.parse(storage?.getItem(key) || "null"); } catch { return null; } };
const write = (key, v, storage) => { try { if (v == null) storage?.removeItem(key); else storage?.setItem(key, JSON.stringify(v)); return true; } catch { return false; } };

/** The parked car: { lat, lon, place, placeKey, placeObj (to open the place again), lotId, lotName, feedId, spaceId, spaceLabel (the lot plan and space the driver confirmed, or ""), note, photo, at } or null. */
export function getParked(storage = globalThis.localStorage) {
  const v = read(KEY, storage);
  return v && Number.isFinite(v.lat) && Number.isFinite(v.lon) ? v : null;
}

/**
 * Save where the car is. A photo that does not fit in storage is dropped
 * (the spot itself is kept). Also remembers the lot as the place's usual lot.
 * Returns the saved entry.
 */
export function parkHere(spot, storage = globalThis.localStorage, now = Date.now()) {
  if (!spot || !Number.isFinite(spot.lat) || !Number.isFinite(spot.lon)) return null;
  const entry = { lat: spot.lat, lon: spot.lon, place: spot.place || "", placeKey: spot.placeKey || "", lotId: spot.lotId || "", lotName: spot.lotName || "", feedId: spot.feedId || "", spaceId: spot.spaceId || "", spaceLabel: spot.spaceLabel || "", note: spot.note || "", photo: spot.photo || "", at: spot.at || now, placeObj: spot.placeObj || null };
  // Pilot pins are approximate locations, never confirmed space IDs.
  if (["front","east"].includes(spot.mosqueArea)) {
    entry.mosqueArea = spot.mosqueArea;
    entry.pinSource = spot.pinSource;
    entry.accuracy = spot.accuracy;
  }
  if (spot.walkPlan && JSON.stringify(spot.walkPlan).length < 120000) entry.walkPlan = spot.walkPlan;
  if (spot.layout && JSON.stringify(spot.layout).length < 400000) entry.layout=spot.layout;
  let stored=write(KEY,entry,storage);
  if(!stored && entry.layout) {
    delete entry.layout;
    stored=write(KEY,entry,storage);
  }
  if (!stored) {
    delete entry.walkPlan;
    if (!write(KEY, entry, storage)) {
      entry.photo = "";
      if (!write(KEY, entry, storage)) return null;
    }
  }
  if (entry.placeKey && entry.lotId) {
    const usual = read(USUAL, storage) || {};
    usual[entry.placeKey] = { lotId: entry.lotId, lotName: entry.lotName, at: entry.at };
    write(USUAL, usual, storage);
  }
  return entry;
}

/** Change the note or photo of the parked car. */
export function updateParked(patch, storage = globalThis.localStorage) {
  const cur = getParked(storage);
  if (!cur) return null;
  const next = { ...cur, ...patch };
  if (!write(KEY, next, storage)) {
    if (patch.photo) return null; // photo too big for this device's storage
  }
  return next;
}

export function clearParked(storage = globalThis.localStorage) { return write(KEY, null, storage); }

/** The lot the driver last parked in at this place: { lotId, lotName, at } or null. */
export function usualLot(placeKey, storage = globalThis.localStorage) {
  return (placeKey && (read(USUAL, storage) || {})[placeKey]) || null;
}

/**
 * Directions to an exact point in the driver's maps app.
 * app: "apple" | "google" | "waze"; mode: "walking" | "driving".
 * Apple: the unified Maps URL (iOS 18.4+), which takes the coordinate as the
 * destination (the older "daddr=lat,lon" link was swapped for the nearest
 * named place). Google and Waze take exact coordinates on every phone.
 * Waze only drives: walking falls back to Apple (Apple devices) or Google.
 */
export function directionsUrl(at, { app = "google", mode = "driving", appleDevice = false } = {}) {
  const p = `${at.lat.toFixed(6)},${at.lon.toFixed(6)}`;
  if (app === "waze" && mode === "walking") app = appleDevice ? "apple" : "google";
  if (app === "apple") return `https://maps.apple.com/directions?destination=${p}&mode=${mode}`;
  if (app === "waze") return `https://waze.com/ul?ll=${p}&navigate=yes`;
  return `https://www.google.com/maps/dir/?api=1&destination=${p}&travelmode=${mode}`;
}

/** Walking directions back to the car. */
export function walkBackUrl(car, opts = {}) {
  return directionsUrl(car, { ...opts, mode: "walking" });
}

export const MAPS_APPS = [
  { id: "apple", label: "Apple Maps", appleOnly: true },
  { id: "google", label: "Google Maps" },
  { id: "waze", label: "Waze", note: "driving only" },
];

/** "just now", "25 min ago", "3 h ago", "2 days ago". */
export function parkedAgo(at, now = Date.now()) {
  const m = Math.max(0, Math.floor((now - at) / 60000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 36) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}
