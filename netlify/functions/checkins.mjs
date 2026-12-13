// Check-ins: "I parked in this space", shared with every driver so the lot's
// map shows that space taken. Netlify Blobs, like the shared lots; no other service.
//
//   GET    /.netlify/functions/checkins?feeds=<lot plan ids, comma separated>
//                    -> { feeds: { <feedId>: { <spaceId>: { at } } }, now }
//   POST   /.netlify/functions/checkins   { token, feedId, spaceId }  -> { ok, until }
//   DELETE /.netlify/functions/checkins   (header x-device-token)     -> { ok }   "I've left"
//
// Privacy: no account, no location. A device is a random token made on the
// phone, stored here only as a short hash, and never sent back. Only which
// space is taken and since when is shared.
//
// A device has at most one check-in: parking again moves it. A check-in ends
// when the driver says they've left, or by itself after HOURS (a forgotten
// "I've left" can only hide a free space, never show a taken one as free).
//
// Each check-in is its own key, with everything in the key's name:
//   c/<feed hash>/<space id>/<at>-<until>-<device hash>
// so a lot is read with one listing, and two drivers checking in at the same
// moment can never overwrite each other. d/<device hash> points to the
// device's current check-in.
import { getStore } from "@netlify/blobs";

export const HOURS = 12;
const FEED = /^[a-z0-9-]{3,60}$/;
const SPACE = /^[A-Za-z0-9_.:-]{1,60}$/;
const TOKEN = /^[A-Za-z0-9_-]{24,100}$/;
const MAX_FEEDS = 60;
const MAX_PER_FEED = 5000;

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { "content-type": "application/json", "cache-control": "no-store" },
});
async function sha256(text) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
const feedDir = async (feedId) => `c/${(await sha256(`feed:${feedId}`)).slice(0, 24)}/`;
const devKey = async (token) => `d/${(await sha256(`dev:${token}`)).slice(0, 32)}`;

/** A check-in key's parts, or null. */
export function parseKey(key) {
  const m = /^c\/[0-9a-f]{24}\/([^/]+)\/(\d+)-(\d+)-([0-9a-f]{12})$/.exec(key);
  return m ? { spaceId: decodeURIComponent(m[1]), at: Number(m[2]), until: Number(m[3]), dev: m[4] } : null;
}

/** The active check-ins of one lot plan: { spaceId: { at } } (the newest per space). Expired keys are removed. */
async function readFeed(store, feedId, now) {
  const { blobs } = await store.list({ prefix: await feedDir(feedId) });
  const out = {};
  const gone = [];
  for (const b of blobs.slice(0, MAX_PER_FEED * 2)) {
    const k = parseKey(b.key);
    if (!k) continue;
    if (k.until <= now) { gone.push(b.key); continue; }
    if (!out[k.spaceId] || out[k.spaceId].at < k.at) out[k.spaceId] = { at: k.at };
  }
  await Promise.all(gone.slice(0, 50).map((k) => store.delete(k))); // tidy up a few per read
  return out;
}

async function release(store, token) {
  const dk = await devKey(token);
  const cur = await store.get(dk, { type: "json" });
  if (cur?.key) await store.delete(cur.key);
  await store.delete(dk);
}

export async function handle(req, store, now = Date.now()) {
  const url = new URL(req.url);
  try {
    if (req.method === "GET") {
      const feeds = [...new Set((url.searchParams.get("feeds") || "").split(",").filter((f) => FEED.test(f)))].slice(0, MAX_FEEDS);
      if (!feeds.length) return json({ error: "feeds needed" }, 400);
      const out = {};
      for (const [i, v] of (await Promise.all(feeds.map((f) => readFeed(store, f, now)))).entries()) out[feeds[i]] = v;
      return json({ feeds: out, now });
    }
    if (req.method === "POST") {
      const text = await req.text();
      if (text.length > 2000) return json({ error: "too big" }, 413);
      let body;
      try { body = JSON.parse(text); } catch { return json({ error: "bad json" }, 400); }
      const { token, feedId, spaceId } = body || {};
      if (!TOKEN.test(String(token || ""))) return json({ error: "bad token" }, 400);
      if (!FEED.test(String(feedId || "")) || !SPACE.test(String(spaceId || ""))) return json({ error: "bad space" }, 400);
      const dir = await feedDir(feedId);
      const { blobs } = await store.list({ prefix: dir });
      if (blobs.length >= MAX_PER_FEED) return json({ error: "too many check-ins in this lot" }, 429);
      await release(store, token); // one car per device: parking again moves it
      const until = now + HOURS * 3600_000;
      const dev = (await sha256(`dev:${token}`)).slice(0, 12);
      const key = `${dir}${encodeURIComponent(spaceId)}/${now}-${until}-${dev}`;
      await store.setJSON(key, {});
      await store.setJSON(await devKey(token), { key });
      return json({ ok: true, until });
    }
    if (req.method === "DELETE") {
      const token = req.headers.get("x-device-token") || "";
      if (!TOKEN.test(token)) return json({ error: "bad token" }, 400);
      await release(store, token);
      return json({ ok: true });
    }
    return json({ error: "method not allowed" }, 405);
  } catch (e) {
    return json({ error: "server error", detail: String(e?.message || e).slice(0, 200) }, 500);
  }
}

export default async (req) => handle(req, getStore({ name: "checkins", consistency: "strong" }));
