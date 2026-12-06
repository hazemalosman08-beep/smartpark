// Shared lots: lots built by hand on the campus map, saved for every device
// (drivers' phones load them from here). Netlify Blobs, included in Netlify's
// plans; no other service.
//
//   GET    /.netlify/functions/lots?place=<place key>       -> { lots: [...] }
//   PUT    /.netlify/functions/lots   { lot, token }         -> { ok, lot }
//   DELETE /.netlify/functions/lots?place=..&id=..  (header x-lot-token)
//
// Anyone can read. A lot can only be changed or removed with the secret token
// of the device that first saved it (stored here only as a SHA-256 hash).
import { getStore } from "@netlify/blobs";

const MAX_BYTES = 400_000; // one lot plan (thousands of spaces fit)
const MAX_LOTS_PER_PLACE = 300;
const ID = /^feed-[a-z0-9-]{4,40}$/;
const TOKEN = /^[A-Za-z0-9_-]{24,100}$/;
const FIELDS = ["id", "place", "placeName", "lotId", "lotName", "calibration", "placement", "handBuilt", "aerial", "geo", "updatedAt", "createdAt"];

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { "content-type": "application/json", "cache-control": "no-store" },
});
async function sha256(text) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
// One folder per place: the key is a hash, so any place name is a safe key.
const placeDir = async (place) => `p-${(await sha256(String(place))).slice(0, 32)}`;

/** Only what the guide needs, checked. Returns [lot, error]. */
export function cleanLot(raw) {
  if (!raw || typeof raw !== "object") return [null, "no lot"];
  const lot = {};
  for (const k of FIELDS) if (raw[k] !== undefined) lot[k] = raw[k];
  if (!ID.test(String(lot.id || ""))) return [null, "bad id"];
  if (typeof lot.place !== "string" || !lot.place || lot.place.length > 200) return [null, "bad place"];
  if (lot.lotId === undefined || String(lot.lotId).length > 80) return [null, "bad lotId"];
  const stalls = lot.calibration?.stalls;
  if (!Array.isArray(stalls) || !stalls.length || stalls.length > 3000) return [null, "bad plan"];
  for (const k of ["placeName", "lotName"]) if (lot[k] !== undefined) lot[k] = String(lot[k]).slice(0, 120);
  lot.handBuilt = true;
  if (JSON.stringify(lot).length > MAX_BYTES) return [null, "lot too big"];
  return [lot, null];
}

export async function handle(req, store) {
  const url = new URL(req.url);
  try {
    if (req.method === "GET") {
      const place = url.searchParams.get("place");
      if (!place) return json({ error: "place needed" }, 400);
      const { blobs } = await store.list({ prefix: `${await placeDir(place)}/` });
      const lots = (await Promise.all(blobs.slice(0, MAX_LOTS_PER_PLACE).map((b) => store.get(b.key, { type: "json" }))))
        .filter(Boolean).map((r) => r.lot);
      return json({ lots });
    }
    if (req.method === "PUT") {
      const text = await req.text();
      if (text.length > MAX_BYTES + 2000) return json({ error: "too big" }, 413);
      let body;
      try { body = JSON.parse(text); } catch { return json({ error: "bad json" }, 400); }
      if (!TOKEN.test(String(body?.token || ""))) return json({ error: "bad token" }, 400);
      const [lot, err] = cleanLot(body.lot);
      if (err) return json({ error: err }, 400);
      const dir = await placeDir(lot.place);
      const key = `${dir}/${lot.id}`;
      const hash = await sha256(body.token);
      const old = await store.get(key, { type: "json" });
      if (old && old.tokenHash !== hash) return json({ error: "this lot was saved by another device" }, 403);
      if (!old) {
        const { blobs } = await store.list({ prefix: `${dir}/` });
        if (blobs.length >= MAX_LOTS_PER_PLACE) return json({ error: "too many lots at this place" }, 429);
      }
      lot.updatedAt = new Date().toISOString();
      await store.setJSON(key, { lot, tokenHash: hash });
      return json({ ok: true, lot });
    }
    if (req.method === "DELETE") {
      const place = url.searchParams.get("place"), id = url.searchParams.get("id");
      const token = req.headers.get("x-lot-token") || "";
      if (!place || !ID.test(id || "") || !TOKEN.test(token)) return json({ error: "bad request" }, 400);
      const key = `${await placeDir(place)}/${id}`;
      const old = await store.get(key, { type: "json" });
      if (!old) return json({ ok: true });
      if (old.tokenHash !== (await sha256(token))) return json({ error: "this lot was saved by another device" }, 403);
      await store.delete(key);
      return json({ ok: true });
    }
    return json({ error: "method not allowed" }, 405);
  } catch (e) {
    return json({ error: "server error", detail: String(e?.message || e).slice(0, 200) }, 500);
  }
}

export default async (req) => handle(req, getStore({ name: "shared-lots", consistency: "strong" }));
