// Soft holds: while a SmartPark driver is being guided to a space, other
// SmartPark drivers are not sent to it. NOT a reservation: drivers without the
// app (and anyone ignoring it) can still park there; the app says so.
// Netlify Blobs, like check-ins.
//
//   GET    /.netlify/functions/holds?feeds=<ids>   (header x-device-token optional)
//            -> { feeds: { <feedId>: { <spaceId>: { until, mine } } }, now }
//   POST   /.netlify/functions/holds { token, feedId, spaceId, seconds }
//            -> { ok, until } | 409 { error, until } (another driver holds it)
//   DELETE /.netlify/functions/holds   (header x-device-token)   -> { ok }
//
// A device holds at most one space (a new hold replaces it), for at most
// MAX_SECONDS. Keys: h/<feed hash>/<space id>/<until>-<device hash>; the
// device token is stored only as a hash. At most PER_HOUR holds per device.
import { getStore } from "@netlify/blobs";

export const MAX_SECONDS = 15 * 60;
export const PER_HOUR = 30;
const FEED = /^[a-z0-9-]{3,60}$/;
const SPACE = /^[A-Za-z0-9_.:-]{1,60}$/;
const TOKEN = /^[A-Za-z0-9_-]{24,100}$/;

const json = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json", "cache-control": "no-store" } });
async function sha256(text) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const feedDir = async (feedId) => `h/${(await sha256(`feed:${feedId}`)).slice(0, 24)}/`;
const devHash = async (token) => (await sha256(`dev:${token}`)).slice(0, 12);
const parse = (key) => {
  const m = /^h\/[0-9a-f]{24}\/([^/]+)\/(\d+)-([0-9a-f]{12})$/.exec(key);
  return m ? { spaceId: decodeURIComponent(m[1]), until: Number(m[2]), dev: m[3] } : null;
};

async function release(store, dev) {
  const ptr = await store.get(`p/${dev}`);
  if (ptr?.key) await store.delete(ptr.key);
  await store.delete(`p/${dev}`);
}

export async function handle(req, store, now = Date.now()) {
  const url = new URL(req.url);
  if (req.method === "GET") {
    const ids = (url.searchParams.get("feeds") || "").split(",").filter((f) => FEED.test(f)).slice(0, 60);
    const token = req.headers.get("x-device-token");
    const mine = token && TOKEN.test(token) ? await devHash(token) : null;
    const feeds = {};
    for (const id of ids) {
      feeds[id] = {};
      const { blobs } = await store.list({ prefix: await feedDir(id) });
      for (const b of blobs) {
        const k = parse(b.key);
        if (!k) continue;
        if (k.until <= now) { await store.delete(b.key); continue; }
        feeds[id][k.spaceId] = { until: k.until, mine: k.dev === mine };
      }
    }
    return json({ feeds, now });
  }
  if (req.method === "DELETE") {
    const token = req.headers.get("x-device-token");
    if (!token || !TOKEN.test(token)) return json({ error: "bad token" }, 400);
    await release(store, await devHash(token));
    return json({ ok: true });
  }
  if (req.method !== "POST") return json({ error: "method" }, 405);
  let body;
  try { body = await req.json(); } catch { return json({ error: "bad body" }, 400); }
  const { token, feedId, spaceId } = body || {};
  if (!TOKEN.test(token || "") || !FEED.test(feedId || "") || !SPACE.test(spaceId || "")) return json({ error: "bad request" }, 400);
  const seconds = Math.max(30, Math.min(MAX_SECONDS, Number(body.seconds) || 300));
  const dev = await devHash(token);
  const hour = Math.floor(now / 3600000);
  const rk = `r/${dev}/${hour}`;
  const used = (await store.get(rk))?.n || 0;
  if (used >= PER_HOUR) return json({ error: "Too many requests. Try again later." }, 429);
  await store.setJSON(rk, { n: used + 1 });
  if (used === 0) await store.delete(`r/${dev}/${hour - 1}`);
  const dir = await feedDir(feedId);
  const { blobs } = await store.list({ prefix: `${dir}${encodeURIComponent(spaceId)}/` });
  for (const b of blobs) {
    const k = parse(b.key);
    if (!k) continue;
    if (k.until <= now) { await store.delete(b.key); continue; }
    if (k.dev !== dev) return json({ error: "Another SmartPark driver is on the way to this space.", until: k.until }, 409);
  }
  await release(store, dev);
  const until = now + seconds * 1000;
  const key = `${dir}${encodeURIComponent(spaceId)}/${until}-${dev}`;
  await store.setJSON(key, { at: now });
  await store.setJSON(`p/${dev}`, { key });
  return json({ ok: true, until });
}

export default async (req) => handle(req, getStore({ name: "holds", consistency: "strong" }));
