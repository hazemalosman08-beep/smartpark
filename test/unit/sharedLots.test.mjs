import test from "node:test";
import assert from "node:assert/strict";
import { handle, cleanLot } from "../../netlify/functions/lots.mjs";

// An in-memory stand-in for Netlify Blobs.
function memStore() {
  const m = new Map();
  return {
    m,
    async list({ prefix }) { return { blobs: [...m.keys()].filter((k) => k.startsWith(prefix)).map((key) => ({ key })) }; },
    async get(key) { return m.has(key) ? JSON.parse(m.get(key)) : null; },
    async setJSON(key, v) { m.set(key, JSON.stringify(v)); },
    async delete(key) { m.delete(key); },
  };
}
const U = "https://x.test/.netlify/functions/lots";
const lot = (over = {}) => ({ id: "feed-abc123", place: "Mosque@42.1,-83.0", lotId: "way/1", lotName: "Front lot", calibration: { stalls: [{ id: "s1", poly: [] }] }, reading: { secret: 1 }, ...over });
const put = (store, body) => handle(new Request(U, { method: "PUT", body: JSON.stringify(body) }), store);
const get = (store, place) => handle(new Request(`${U}?place=${encodeURIComponent(place)}`), store);
const TOK = "a".repeat(48), OTHER = "b".repeat(48);

test("a saved lot is seen by every device, without its readings", async () => {
  const s = memStore();
  assert.equal((await put(s, { lot: lot(), token: TOK })).status, 200);
  const r = await (await get(s, "Mosque@42.1,-83.0")).json();
  assert.equal(r.lots.length, 1);
  assert.equal(r.lots[0].lotName, "Front lot");
  assert.equal(r.lots[0].reading, undefined);
  assert.equal(JSON.stringify(r).includes(TOK), false); // the token never comes back
  assert.equal((await (await get(s, "Elsewhere@1,1")).json()).lots.length, 0);
});

test("only the device that saved a lot can change or remove it", async () => {
  const s = memStore();
  await put(s, { lot: lot(), token: TOK });
  assert.equal((await put(s, { lot: lot({ lotName: "Hacked" }), token: OTHER })).status, 403);
  assert.equal((await put(s, { lot: lot({ lotName: "Renamed" }), token: TOK })).status, 200);
  const del = (t) => handle(new Request(`${U}?place=${encodeURIComponent("Mosque@42.1,-83.0")}&id=feed-abc123`, { method: "DELETE", headers: { "x-lot-token": t } }), s);
  assert.equal((await del(OTHER)).status, 403);
  assert.equal((await (await get(s, "Mosque@42.1,-83.0")).json()).lots[0].lotName, "Renamed");
  assert.equal((await del(TOK)).status, 200);
  assert.equal((await (await get(s, "Mosque@42.1,-83.0")).json()).lots.length, 0);
});

test("bad lots are refused", async () => {
  assert.equal(cleanLot(lot({ id: "../x" }))[1], "bad id");
  assert.equal(cleanLot(lot({ calibration: { stalls: [] } }))[1], "bad plan");
  const s = memStore();
  assert.equal((await put(s, { lot: lot(), token: "short" })).status, 400);
  assert.equal(s.m.size, 0);
});
