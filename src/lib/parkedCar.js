// "Remember where I parked": one parked car on this device (localStorage
// only, nothing is sent anywhere), and each place's usual lot (the lot the
// driver last parked in there), for "Your usual lot" when the place opens.
const KEY = "smartpark-parked-v1";
const USUAL = "smartpark-usual-lots-v1";

const read = (key, storage) => { try { return JSON.parse(storage?.getItem(key) || "null"); } catch { return null; } };
const write = (key, v, storage) => { try { if (v == null) storage?.removeItem(key); else storage?.setItem(key, JSON.stringify(v)); return true; } catch { return false; } };

/** The parked car: { lat, lon, place, placeKey, placeObj (to open the place again), lotId, lotName, note, photo, at } or null. */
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
  const entry = { lat: spot.lat, lon: spot.lon, place: spot.place || "", placeKey: spot.placeKey || "", lotId: spot.lotId || "", lotName: spot.lotName || "", note: spot.note || "", photo: spot.photo || "", at: spot.at || now, placeObj: spot.placeObj || null };
  if (!write(KEY, entry, storage) && entry.photo) { entry.photo = ""; write(KEY, entry, storage); }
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

export function clearParked(storage = globalThis.localStorage) { write(KEY, null, storage); }

/** The lot the driver last parked in at this place: { lotId, lotName, at } or null. */
export function usualLot(placeKey, storage = globalThis.localStorage) {
  return (placeKey && (read(USUAL, storage) || {})[placeKey]) || null;
}

/**
 * Directions to an exact point in the phone's maps app. mode: "walking" | "driving".
 * Apple: the unified Maps URL (iOS 18.4+), which takes the coordinate as the
 * destination; the older "daddr=lat,lon" link is swapped for the nearest
 * named place, which can be a different building than the lot.
 */
export function directionsUrl(at, { apple = false, mode = "driving" } = {}) {
  const p = `${at.lat.toFixed(6)},${at.lon.toFixed(6)}`;
  return apple ? `https://maps.apple.com/directions?destination=${p}&mode=${mode}` : `https://www.google.com/maps/dir/?api=1&destination=${p}&travelmode=${mode}`;
}

/** Walking directions back to the car in the phone's maps app. */
export function walkBackUrl(car, { apple = false } = {}) {
  return directionsUrl(car, { apple, mode: "walking" });
}

/** "just now", "25 min ago", "3 h ago", "2 days ago". */
export function parkedAgo(at, now = Date.now()) {
  const m = Math.max(0, Math.floor((now - at) / 60000));
  if (m < 1) return "just now";
  if (m < 60) return `${m} min ago`;
  const h = Math.round(m / 60);
  if (h < 36) return `${h} h ago`;
  return `${Math.round(h / 24)} days ago`;
}
