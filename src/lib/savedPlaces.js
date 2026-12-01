// Places a driver opened (Recent, newest first) and places they starred
// (Saved). Kept on this device only (localStorage); the user's own list,
// nothing is sent anywhere. Each entry is enough to open the place again:
// name, address line, box, centre and its OpenStreetMap id.
const KEY = "smartpark-places-v1";
export const MAX_RECENT = 6;

const keyOf = (p) => (p.osm ? `${p.osm.type}/${p.osm.id}` : `${p.name}|${p.centre?.lat?.toFixed(4)},${p.centre?.lon?.toFixed(4)}`);
const slim = (p) => JSON.parse(JSON.stringify({ id: p.id, name: p.name, detail: p.detail || "", kind: p.kind || "", bounds: p.bounds, centre: p.centre, osm: p.osm || null, area: p.area }));

export function readPlaces(storage = globalThis.localStorage) {
  try {
    const v = JSON.parse(storage?.getItem(KEY) || "null");
    return { saved: Array.isArray(v?.saved) ? v.saved : [], recent: Array.isArray(v?.recent) ? v.recent : [] };
  } catch { return { saved: [], recent: [] }; }
}

function write(lists, storage) {
  try { storage?.setItem(KEY, JSON.stringify(lists)); } catch { /* full or blocked: lists still work this visit */ }
  return lists;
}

/** A place was opened: first in Recent (no duplicates, at most MAX_RECENT). */
export function addRecent(lists, place, storage = globalThis.localStorage) {
  if (!place?.name || !place.bounds) return lists;
  const k = keyOf(place);
  return write({ ...lists, recent: [slim(place), ...lists.recent.filter((p) => keyOf(p) !== k)].slice(0, MAX_RECENT) }, storage);
}

export const isSaved = (lists, place) => Boolean(place) && lists.saved.some((p) => keyOf(p) === keyOf(place));

/** Star or unstar a place. */
export function toggleSaved(lists, place, storage = globalThis.localStorage) {
  if (!place?.name || !place.bounds) return lists;
  const k = keyOf(place);
  const saved = isSaved(lists, place) ? lists.saved.filter((p) => keyOf(p) !== k) : [slim(place), ...lists.saved];
  return write({ ...lists, saved }, storage);
}

export function removeRecent(lists, place, storage = globalThis.localStorage) {
  const k = keyOf(place);
  return write({ ...lists, recent: lists.recent.filter((p) => keyOf(p) !== k) }, storage);
}
