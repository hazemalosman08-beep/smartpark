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

/** The fields the server keeps (no readings: those come from cameras). */
export function shareable(feed) {
  const { id, place, placeName, lotId, lotName, calibration, placement, aerial, geo, createdAt, updatedAt } = feed;
  return { id, place, placeName, lotId, lotName, calibration, placement, handBuilt: true, aerial, geo, createdAt, updatedAt };
}

export async function fetchSharedLots(place, fetchImpl = fetch) {
  const r = await fetchImpl(`${API}?place=${encodeURIComponent(place)}`, { cache: "no-store" });
  if (!r.ok) throw new Error(`shared lots: ${r.status}`);
  const { lots } = await r.json();
  return Array.isArray(lots) ? lots.map((l) => ({ ...l, shared: true })) : [];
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
