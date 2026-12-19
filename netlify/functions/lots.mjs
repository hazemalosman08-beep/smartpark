// Shared lots: lots built by hand on the campus map, saved for every device
// (drivers' phones load them from here). Netlify Blobs, included in Netlify's
// plans; no other service.
//
//   GET    /.netlify/functions/lots?place=<place key>&lots=<map lot ids, comma separated>
//                                                           -> { lots: [...] }
//          (a lot is found by its place or by any map lot it covers, so a
//          place searched a little differently still finds it)
//   PUT    /.netlify/functions/lots   { lot, token }         -> { ok, lot }
//   DELETE /.netlify/functions/lots?place=..&id=..  (header x-lot-token)
//   POST   /.netlify/functions/lots   { id, token, reading: { at, spaces: [[spaceId, "o"|"f"|"u"]...] } }
//                                                           -> { ok, receivedAt }
//   GET    /.netlify/functions/lots?readings=<lot plan ids> -> { readings: { id: { at, receivedAt, spaces } }, now }
//
// Readings: a camera lot's latest reading, so every driver's phone gets what
// the staff camera sees (every few seconds), not only the device running it.
// Only the device that saved the lot may post its readings; only the latest
// one is kept.
//
// Anyone can read. Only signed-in staff can add a new lot (see staff.mjs).
// A lot can only be changed or removed with the secret token of the device
// that first saved it (stored here only as a SHA-256 hash).
import { getStore } from "@netlify/blobs";
import { staffFromRequest } from "../shared/staffAuth.mjs";

const MAX_BYTES = 400_000; // one lot plan (thousands of spaces fit)
const MAX_LOTS_PER_PLACE = 300;
const ID = /^feed-[a-z0-9-]{4,40}$/;
const TOKEN = /^[A-Za-z0-9_-]{24,100}$/;
const FIELDS = ["id", "place", "placeName", "lotId", "lotName", "calibration", "placement", "handBuilt", "cameraLot", "aerial", "geo", "auto", "lotIds", "updatedAt", "createdAt"];
const MAX_READINGS = 60;
const STATUS = new Set(["o", "f", "u"]);
const MAX_LOT_IDS = 150;

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { "content-type": "application/json", "cache-control": "no-store" },
});
async function sha256(text) {
  const d = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
// One folder per place: the key is a hash, so any place name is a safe key.
const placeDir = async (place) => `p-${(await sha256(String(place))).slice(0, 32)}`;
// And an index per map lot: l-<hash of lot id>/<lot plan id> -> where it is kept.
const lotDir = async (lotId) => `l-${(await sha256(String(lotId))).slice(0, 32)}`;
const idsOf = (lot) => [...new Set([lot?.lotId, ...(Array.isArray(lot?.lotIds) ? lot.lotIds : [])].filter((x) => x !== undefined && x !== null && x !== "").map(String))];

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
  if (lot.lotIds !== undefined) {
    if (!Array.isArray(lot.lotIds) || lot.lotIds.length > 20 || lot.lotIds.some((x) => String(x).length > 80)) return [null, "bad lotIds"];
    lot.lotIds = lot.lotIds.map(String);
  }
  if (lot.auto !== undefined && lot.auto !== null) {
    const a = lot.auto;
    if (typeof a !== "object" || !["lat", "lon", "angle", "mpu", "pcx", "pcy"].every((k) => Number.isFinite(a[k]))) return [null, "bad auto"];
    lot.auto = { lat: a.lat, lon: a.lon, angle: a.angle, flip: Boolean(a.flip), mpu: a.mpu, pcx: a.pcx, pcy: a.pcy };
  }
  // A lot a staff camera reads (its spaces' status comes from the camera); otherwise built by hand.
  lot.cameraLot = Boolean(lot.cameraLot);
  lot.handBuilt = !lot.cameraLot;
  if (JSON.stringify(lot).length > MAX_BYTES) return [null, "lot too big"];
  return [lot, null];
}

export async function handle(req, store, staffStore = null) {
  const url = new URL(req.url);
  try {
    if (req.method === "GET" && url.searchParams.has("readings")) {
      const ids = [...new Set((url.searchParams.get("readings") || "").split(",").filter((x) => ID.test(x)))].slice(0, MAX_READINGS);
      const out = {};
      for (const [i, r] of (await Promise.all(ids.map((id) => store.get(`r/${id}`, { type: "json" })))).entries()) if (r) {
        const { assist, ...reading } = r;
        if (assist && Date.now()-r.receivedAt <= 5000) reading.assist = assist;
        out[ids[i]] = reading;
      }
      return json({ readings: out, now: Date.now() });
    }
    if (req.method === "POST") {
      const text = await req.text();
      if (text.length > 120_000) return json({ error: "too big" }, 413);
      let body;
      try { body = JSON.parse(text); } catch { return json({ error: "bad json" }, 400); }
      const { id, token, reading } = body || {};
      if (!ID.test(String(id || "")) || !TOKEN.test(String(token || ""))) return json({ error: "bad request" }, 400);
      const spaces = reading?.spaces;
      if (!Number.isFinite(reading?.at) || !Array.isArray(spaces) || spaces.length > 3000
        || spaces.some((x) => !Array.isArray(x) || typeof x[0] !== "string" || x[0].length > 60 || !STATUS.has(x[1]))) return json({ error: "bad reading" }, 400);
      const owner = await store.get(`o/${id}`, { type: "json" });
      if (!owner) return json({ error: "save the lot first" }, 404);
      if (owner.tokenHash !== (await sha256(token))) return json({ error: "this lot was saved by another device" }, 403);
      const receivedAt = Date.now();
      const online = reading.online !== false;
      // Only accept bounded encrypted pilot packets from the lot owner.
      const assist = online && typeof reading.assist === "string" && /^[A-Za-z0-9_-]{40,16000}$/.test(reading.assist)
        ? reading.assist : undefined;
      // A stopped camera must also clear free bays on older clients.
      await store.setJSON(`r/${id}`, { at: reading.at, receivedAt, online, assist, spaces: online ? spaces : spaces.map(([key]) => [key, "u"]) });
      return json({ ok: true, receivedAt });
    }
    if (req.method === "GET") {
      const place = url.searchParams.get("place");
      const lotIds = (url.searchParams.get("lots") || "").split(",").filter(Boolean).slice(0, MAX_LOT_IDS);
      if (!place && !lotIds.length) return json({ error: "place needed" }, 400);
      const keys = new Set();
      if (place) for (const b of (await store.list({ prefix: `${await placeDir(place)}/` })).blobs.slice(0, MAX_LOTS_PER_PLACE)) keys.add(b.key);
      const index = await Promise.all(lotIds.map(async (l) => (await store.list({ prefix: `${await lotDir(l)}/` })).blobs.slice(0, 20)));
      for (const b of await Promise.all(index.flat().map((x) => store.get(x.key, { type: "json" })))) if (b?.key) keys.add(b.key);
      const seen = new Set();
      const lots = (await Promise.all([...keys].map((k) => store.get(k, { type: "json" }))))
        .filter(Boolean).map((r) => r.lot).filter((l) => !seen.has(l.id) && seen.add(l.id));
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
      // Who owns a lot plan is kept by its id (o/<id>), whatever place it is
      // under now; older saves only had it with the lot.
      const owner = await store.get(`o/${lot.id}`, { type: "json" });
      const oldKey = owner?.key || key;
      const old = await store.get(oldKey, { type: "json" });
      const ownerHash = owner?.tokenHash || old?.tokenHash;
      if (ownerHash && ownerHash !== hash) return json({ error: "this lot was saved by another device" }, 403);
      if (!ownerHash && !(staffStore && await staffFromRequest(req, staffStore))) return json({ error: "Sign in as staff to add a lot." }, 401);
      if (!old || oldKey !== key) {
        const { blobs } = await store.list({ prefix: `${dir}/` });
        if (blobs.length >= MAX_LOTS_PER_PLACE) return json({ error: "too many lots at this place" }, 429);
      }
      lot.updatedAt = new Date().toISOString();
      await store.setJSON(key, { lot, tokenHash: hash });
      await store.setJSON(`o/${lot.id}`, { key, tokenHash: hash });
      // Moved to other map lots or another place: the old entries go.
      if (old && oldKey !== key) await store.delete(oldKey);
      for (const l of idsOf(old?.lot)) if (!idsOf(lot).includes(l)) await store.delete(`${await lotDir(l)}/${lot.id}`);
      for (const l of idsOf(lot)) await store.setJSON(`${await lotDir(l)}/${lot.id}`, { key });
      return json({ ok: true, lot });
    }
    if (req.method === "DELETE") {
      const place = url.searchParams.get("place"), id = url.searchParams.get("id");
      const token = req.headers.get("x-lot-token") || "";
      if (!ID.test(id || "") || !TOKEN.test(token)) return json({ error: "bad request" }, 400);
      const owner = await store.get(`o/${id}`, { type: "json" });
      const key = owner?.key || (place ? `${await placeDir(place)}/${id}` : null);
      const old = key ? await store.get(key, { type: "json" }) : null;
      if (!old && !owner) return json({ ok: true });
      if ((owner?.tokenHash || old?.tokenHash) !== (await sha256(token))) return json({ error: "this lot was saved by another device" }, 403);
      if (key) await store.delete(key);
      await store.delete(`o/${id}`);
      await store.delete(`r/${id}`);
      for (const l of idsOf(old?.lot)) await store.delete(`${await lotDir(l)}/${id}`);
      return json({ ok: true });
    }
    return json({ error: "method not allowed" }, 405);
  } catch (e) {
    return json({ error: "server error", detail: String(e?.message || e).slice(0, 200) }, 500);
  }
}

export default async (req) => handle(req, getStore({ name: "shared-lots", consistency: "strong" }), getStore({ name: "staff", consistency: "strong" }));
