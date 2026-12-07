// Lots built by hand, saved on the SmartPark server (a Netlify function) so
// every device sees them: drivers' phones load them for the place they open.
// The device that saves a lot keeps its secret edit token; only it can change
// or remove that lot. Without the server (local preview, offline) the lot
// stays on this device only, as before.
const API = "/.netlify/functions/lots";
const TOKENS = "smartpark-lot-tokens-v1";

function tokens() {
  try { return JSON.parse(localStorage.getItem(TOKENS) || "{}") || {}; } catch { return {}; }
}
function tokenFor(id, create = true) {
  const all = tokens();
  if (!all[id] && create) {
    const b = new Uint8Array(24);
    crypto.getRandomValues(b);
    all[id] = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
    try { localStorage.setItem(TOKENS, JSON.stringify(all)); } catch { /* storage blocked */ }
  }
  return all[id] || null;
}
/** True when this device saved the lot (and so may edit it). */
export const canEdit = (id) => Boolean(tokenFor(id, false));

/**
 * A link that lets another device of the same staff (their phone and their
 * computer) edit this lot too: it carries the lot's edit token. Only the
 * device that can edit the lot can make one.
 */
export function editLink(id, origin = typeof location !== "undefined" ? location.origin : "") {
  const t = tokenFor(id, false);
  return t ? `${origin}/?editlot=${encodeURIComponent(`${id}~${t}`)}` : null;
}
/** Opened with an edit link: keep its token (this device may edit the lot now). Returns the lot id, or null. */
export function acceptEditLink(search = typeof location !== "undefined" ? location.search : "") {
  const v = new URLSearchParams(search).get("editlot") || "";
  const m = /^(feed-[a-z0-9-]{4,40})~([A-Za-z0-9_-]{24,100})$/.exec(v);
  if (!m) return null;
  const all = tokens();
  all[m[1]] = m[2];
  try { localStorage.setItem(TOKENS, JSON.stringify(all)); } catch { return null; }
  return m[1];
}

/** The fields the server keeps (no readings: those come from cameras). */
export function shareable(feed) {
  const { id, place, placeName, lotId, lotIds, lotName, calibration, placement, auto, aerial, geo, createdAt, updatedAt } = feed;
  return { id, place, placeName, lotId, lotIds, lotName, calibration, placement, auto, handBuilt: true, aerial, geo, createdAt, updatedAt };
}

/** Lots saved for a place, or for any of its map lots (lotIds), so a place searched a little differently still finds them. */
export async function fetchSharedLots(place, lotIds = [], fetchImpl = fetch) {
  const ids = [...new Set(lotIds.map(String))];
  const chunks = [];
  for (let i = 0; i < ids.length; i += 100) chunks.push(ids.slice(i, i + 100));
  const urls = (chunks.length ? chunks : [[]]).map((c, i) => `${API}?${i === 0 && place ? `place=${encodeURIComponent(place)}&` : ""}${c.length ? `lots=${encodeURIComponent(c.join(","))}` : ""}`);
  const out = new Map();
  for (const url of urls) {
    const r = await fetchImpl(url, { cache: "no-store" });
    if (!r.ok) throw new Error(`shared lots: ${r.status}`);
    const { lots } = await r.json();
    for (const l of Array.isArray(lots) ? lots : []) out.set(l.id, { ...l, shared: true });
  }
  return [...out.values()];
}

export async function publishLot(feed, fetchImpl = fetch) {
  const r = await fetchImpl(API, { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ lot: shareable(feed), token: tokenFor(feed.id) }) });
  const body = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(body.error || `save failed (${r.status})`);
  return body.lot;
}

export async function unpublishLot(feed, fetchImpl = fetch) {
  const token = tokenFor(feed.id, false);
  if (!token) return false;
  const r = await fetchImpl(`${API}?place=${encodeURIComponent(feed.place)}&id=${encodeURIComponent(feed.id)}`, { method: "DELETE", headers: { "x-lot-token": token } });
  return r.ok;
}
