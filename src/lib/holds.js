// Soft holds on the phone (netlify/functions/holds.mjs): "I'm driving to this
// space", so other SmartPark drivers are sent elsewhere. Not a reservation.
// Without the server (preview, offline) holds are simply skipped.
import { deviceToken } from "./checkins.js";

const API = "/.netlify/functions/holds";

/** Resolves to { ok, until } | { ok: false, taken: true, until } | null (no server). */
export async function holdSpace(feedId, spaceId, seconds, { fetchFn = globalThis.fetch, token = deviceToken() } = {}) {
  try {
    const r = await fetchFn(API, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token, feedId, spaceId, seconds: Math.round(seconds) }) });
    if (r.status === 409) return { ok: false, taken: true, ...(await r.json().catch(() => ({}))) };
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

export async function releaseHold({ fetchFn = globalThis.fetch, token = deviceToken() } = {}) {
  try { return (await fetchFn(API, { method: "DELETE", headers: { "x-device-token": token } })).ok; } catch { return false; }
}

/** { feedId: { spaceId: { until, mine } } } or null. */
export async function fetchHolds(feedIds, { fetchFn = globalThis.fetch, token = deviceToken() } = {}) {
  const ids = [...new Set(feedIds.filter(Boolean))];
  if (!ids.length) return {};
  try {
    const r = await fetchFn(`${API}?feeds=${encodeURIComponent(ids.join(","))}`, { headers: { "x-device-token": token } });
    return r.ok ? (await r.json()).feeds : null;
  } catch { return null; }
}

/** Spaces held by OTHER drivers right now: Set of "feedId|spaceId". */
export function heldByOthers(holds, now = Date.now()) {
  const out = new Set();
  for (const [feedId, spaces] of Object.entries(holds || {})) for (const [spaceId, h] of Object.entries(spaces)) if (!h.mine && h.until > now) out.add(`${feedId}|${spaceId}`);
  return out;
}
