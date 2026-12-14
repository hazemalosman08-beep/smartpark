// Check-ins on the phone: "I parked in this space" sent to the SmartPark
// server (netlify/functions/checkins.mjs) so every driver's map shows it
// taken, and "I've left" to free it. No account: the phone makes a random
// device token once and keeps it. Without the server (local preview,
// offline) nothing is shared and the app works as before.
const API = "/.netlify/functions/checkins";
const KEY = "smartpark-device-v1";

/** This phone's random token (made once). */
export function deviceToken(storage = globalThis.localStorage, rand = (b) => crypto.getRandomValues(b)) {
  try {
    const t = storage?.getItem(KEY);
    if (t && /^[A-Za-z0-9_-]{24,100}$/.test(t)) return t;
  } catch { /* storage blocked */ }
  const b = rand(new Uint8Array(24));
  const t = [...b].map((x) => x.toString(16).padStart(2, "0")).join("");
  try { storage?.setItem(KEY, t); } catch { /* storage blocked: a new token next time */ }
  return t;
}

/** "I parked in this space." Resolves to { ok, until }, { ok: false, error } (limit reached) or null (no server / offline). */
export async function checkIn(feedId, spaceId, { fetchFn = globalThis.fetch, token = deviceToken() } = {}) {
  try {
    const r = await fetchFn(API, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ token, feedId, spaceId }) });
    if (r.status === 429) return { ok: false, error: (await r.json().catch(() => ({}))).error || "Too many check-ins. Try again later." };
    return r.ok ? await r.json() : null;
  } catch { return null; }
}

/** "I've left." Resolves to true when the server freed the space. */
export async function checkOut({ fetchFn = globalThis.fetch, token = deviceToken() } = {}) {
  try {
    const r = await fetchFn(API, { method: "DELETE", headers: { "x-device-token": token } });
    return r.ok;
  } catch { return false; }
}

/** Active check-ins of these lot plans: { feedId: { spaceId: { at } } }, or null (no server / offline). */
export async function fetchCheckins(feedIds, { fetchFn = globalThis.fetch } = {}) {
  const ids = [...new Set(feedIds.filter(Boolean))];
  if (!ids.length) return {};
  try {
    const r = await fetchFn(`${API}?feeds=${encodeURIComponent(ids.join(","))}`);
    if (!r.ok || !(r.headers.get("content-type") || "").includes("json")) return null;
    return (await r.json()).feeds || {};
  } catch { return null; }
}

/**
 * A lot's space statuses with its check-ins added. What a camera sees wins:
 * a space a camera reads free or taken keeps that reading; a check-in only
 * marks a space no camera sees (unknown, or not in the camera's reading) as
 * taken, with source "app". overrideAll: the statuses are a demo's made-up
 * cars, and every check-in wins. Returns a new Map; `statuses` is not changed.
 */
export function withCheckins(statuses, checkins, { overrideAll = false } = {}) {
  const out = new Map(statuses || []);
  for (const [id, c] of Object.entries(checkins || {})) {
    const cur = out.get(id);
    // overrideAll: the statuses are made up (a demo lot with no camera), so a real check-in beats them.
    if (!overrideAll && cur && (cur.status === "free" || cur.status === "occupied")) continue;
    out.set(id, { status: "occupied", confidence: 1, vehicle_id: "", source: "app", at: c.at });
  }
  return out;
}

/** Check-in arrivals per hour of these lot plans: { feedId: { <hour since 1970, UTC>: n } }, or null (no server / offline). */
export async function fetchHistory(feedIds, { fetchFn = globalThis.fetch } = {}) {
  const ids = [...new Set(feedIds.filter(Boolean))];
  if (!ids.length) return {};
  try {
    const r = await fetchFn(`${API}?history=${encodeURIComponent(ids.join(","))}`);
    if (!r.ok || !(r.headers.get("content-type") || "").includes("json")) return null;
    return (await r.json()).history || {};
  } catch { return null; }
}
