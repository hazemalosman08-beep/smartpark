import test from "node:test";
import assert from "node:assert/strict";
import { handle, cleanLot } from "../../netlify/functions/lots.mjs";
import { newUser, startSession, userKey } from "../../netlify/shared/staffAuth.mjs";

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
// A signed-in staff member: only staff can add a new lot.
const STAFF = memStore();
const staffUser = await newUser("staff@example.com", "a long password", "staff");
await STAFF.setJSON(await userKey(staffUser.email), staffUser);
const SESSION = await startSession(STAFF, staffUser);
const put = (store, body, auth = SESSION) => handle(new Request(U, { method: "PUT", headers: auth ? { authorization: `Bearer ${auth}` } : {}, body: JSON.stringify(body) }), store, STAFF);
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

test("a lot is found by the map lots it covers, even when the place is searched differently", async () => {
  const s = memStore();
  await put(s, { lot: lot({ lotId: "way/1", lotIds: ["way/1", "way/2"] }), token: TOK });
  const byLots = async (place, ids) => (await (await handle(new Request(`${U}?place=${encodeURIComponent(place)}&lots=${ids.join(",")}`), s)).json()).lots;
  assert.equal((await byLots("Mosque@42.101,-83.0", ["way/2", "way/7"])).length, 1);
  assert.equal((await byLots("Mosque@42.101,-83.0", ["way/7"])).length, 0);
  assert.equal((await byLots("Mosque@42.1,-83.0", ["way/2"])).length, 1); // no doubles
  // moved to another place key and other lots: found there, not by the old lot
  await put(s, { lot: lot({ place: "Mosque@42.2,-83.0", lotId: "way/3", lotIds: ["way/3"] }), token: TOK });
  assert.equal((await byLots("Mosque@42.101,-83.0", ["way/2"])).length, 0);
  assert.equal((await byLots("Mosque@42.101,-83.0", ["way/3"])).length, 1);
  assert.equal((await get(s, "Mosque@42.1,-83.0").then((r) => r.json())).lots.length, 0);
  // another device can't take it over under a different place
  assert.equal((await put(s, { lot: lot({ place: "Elsewhere@1,1" }), token: OTHER })).status, 403);
  // removed: gone everywhere
  const del = await handle(new Request(`${U}?id=feed-abc123`, { method: "DELETE", headers: { "x-lot-token": TOK } }), s);
  assert.equal(del.status, 200);
  assert.equal((await byLots("x", ["way/3"])).length, 0);
  assert.equal(s.m.size, 0);
});

test("an edit link lets the staff's other device edit the same lot", async () => {
  const store = new Map();
  globalThis.localStorage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k) };
  const { canEdit, editLink, acceptEditLink } = await import("../../src/lib/sharedLots.js");
  const id = "feed-mosque-builtin";
  store.set("smartpark-lot-tokens-v1", JSON.stringify({ [id]: "a".repeat(48) }));
  const link = editLink(id, "https://x.test");
  assert.ok(link.startsWith("https://x.test/?editlot="));
  store.clear(); // the other device
  assert.equal(canEdit(id), false);
  assert.equal(acceptEditLink(new URL(link).search), id);
  assert.equal(canEdit(id), true);
  assert.equal(acceptEditLink("?editlot=bad"), null);
  delete globalThis.localStorage;
});

test("camera lots: only the saving device posts readings; every phone reads the latest", async () => {
  const s = memStore();
  const post = (body) => handle(new Request(U, { method: "POST", body: JSON.stringify(body) }), s);
  const reading = (at, c = "o") => ({ at, spaces: [["s1", c]] });
  assert.equal((await post({ id: "feed-abc123", token: TOK, reading: reading(1) })).status, 404); // lot not saved yet
  await put(s, { lot: lot({ cameraLot: true }), token: TOK });
  const saved = (await (await get(s, "Mosque@42.1,-83.0")).json()).lots[0];
  assert.deepEqual([saved.cameraLot, saved.handBuilt], [true, false]);
  assert.equal((await post({ id: "feed-abc123", token: OTHER, reading: reading(2) })).status, 403);
  assert.equal((await post({ id: "feed-abc123", token: TOK, reading: { at: 3, spaces: [["s1", "x"]] } })).status, 400);
  assert.equal((await post({ id: "feed-abc123", token: TOK, reading: reading(4, "f") })).status, 200);
  const r = await (await handle(new Request(`${U}?readings=feed-abc123,feed-none1`), s)).json();
  assert.deepEqual(Object.keys(r.readings), ["feed-abc123"]);
  assert.deepEqual([r.readings["feed-abc123"].at, r.readings["feed-abc123"].spaces], [4, [["s1", "f"]]]);
  assert.ok(r.readings["feed-abc123"].receivedAt <= r.now);
  // a hand-built lot stays hand-built
  await put(s, { lot: lot({ id: "feed-hand01" }), token: TOK });
  assert.equal((await (await get(s, "Mosque@42.1,-83.0")).json()).lots.find((l) => l.id === "feed-hand01").handBuilt, true);
});

test("only signed-in staff can add a new lot; the device that saved it can still update it", async () => {
  const s = memStore();
  assert.equal((await put(s, { lot: lot(), token: TOK }, null)).status, 401);
  assert.equal((await put(s, { lot: lot(), token: TOK }, "x".repeat(43))).status, 401);
  assert.equal((await put(s, { lot: lot(), token: TOK })).status, 200);
  assert.equal((await put(s, { lot: lot({ lotName: "Renamed" }), token: TOK }, null)).status, 200);
  assert.equal((await put(s, { lot: lot({ id: "feed-other1" }), token: OTHER }, null)).status, 401);
});

test("stopping a camera clears free bays even for clients without the offline badge", async () => {
  const s = memStore();
  await put(s, { lot: lot({cameraLot:true}), token:TOK });
  const response = await handle(new Request(U, { method:"POST", body: JSON.stringify({
    id:"feed-abc123", token:TOK, reading:{ at:1000, online:false, spaces:[["s1","f"]] },
  }) }),s);
  assert.equal(response.status,200);
  const result = await (await handle(new Request(U+"?readings=feed-abc123"), s)).json();
  assert.equal(result.readings["feed-abc123"].online,false);
  assert.deepEqual(result.readings["feed-abc123"].spaces,[["s1","u"]]);
});

test("pilot readings relay bounded opaque data only for recent online snapshots",async()=>{
  const store=memStore();
  const id="feed-abc123";
  await put(store,{lot:lot({cameraLot:true}),token:TOK});
  const sample="z".repeat(100);
  const post=async(assist,online=true)=>{
    const reading={at:Date.now(),spaces:[["s1","f"]],online,assist,tracks:[{vehicle_id:"local"}]};
    const response=await handle(new Request(U,{method:"POST",body:JSON.stringify({id,token:TOK,reading})}),store);
    assert.equal(response.status,200);
  };
  const read=async()=> (await (await handle(new Request(U+"?readings="+id),store)).json()).readings[id];
  await post(sample);
  assert.equal((await read()).assist,sample);
  assert.equal((await read()).tracks,undefined);
  const stale=await read();
  await store.setJSON("r/"+id,{...stale,receivedAt:Date.now()-6000});
  assert.equal((await read()).assist,undefined);
  await post(sample,false);
  assert.equal((await read()).assist,undefined);
  await post({points:[]});
  assert.equal((await read()).assist,undefined);
  await post("x".repeat(16001));
  assert.equal((await read()).assist,undefined);
});
