import test from "node:test";
import assert from "node:assert/strict";
import { HOURS, handle, parseKey } from "../../netlify/functions/checkins.mjs";
import { checkIn, checkOut, deviceToken, fetchCheckins, withCheckins } from "../../src/lib/checkins.js";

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
const U = "https://x.test/.netlify/functions/checkins";
const A = "a".repeat(48), B = "b".repeat(48);
const park = (s, token, feedId, spaceId, now) => handle(new Request(U, { method: "POST", body: JSON.stringify({ token, feedId, spaceId }) }), s, now);
const leave = (s, token, now) => handle(new Request(U, { method: "DELETE", headers: { "x-device-token": token } }), s, now);
const read = async (s, feeds, now) => (await (await handle(new Request(`${U}?feeds=${feeds}`), s, now)).json()).feeds;

test("a check-in is seen by every device, without who made it", async () => {
  const s = memStore();
  assert.equal((await park(s, A, "feed-mosque", "F2", 1000)).status, 200);
  const r = await read(s, "feed-mosque,feed-other", 2000);
  assert.deepEqual(r, { "feed-mosque": { F2: { at: 1000 } }, "feed-other": {} });
  const raw = JSON.stringify([...s.m.entries()]);
  assert.equal(raw.includes(A), false); // the token is never stored
});

test("parking again moves the device's one check-in", async () => {
  const s = memStore();
  await park(s, A, "feed-mosque", "F2", 1000);
  await park(s, A, "feed-mosque", "F7", 2000);
  assert.deepEqual(Object.keys((await read(s, "feed-mosque", 3000))["feed-mosque"]), ["F7"]);
});

test("two drivers at the same moment both count", async () => {
  const s = memStore();
  await Promise.all([park(s, A, "feed-mosque", "F2", 1000), park(s, B, "feed-mosque", "F3", 1000)]);
  assert.deepEqual(Object.keys((await read(s, "feed-mosque", 1500))["feed-mosque"]).sort(), ["F2", "F3"]);
});

test("I've left frees the space; another device can't free it", async () => {
  const s = memStore();
  await park(s, A, "feed-mosque", "F2", 1000);
  await leave(s, B, 1100); // B has no check-in: nothing happens to A's
  assert.ok((await read(s, "feed-mosque", 1200))["feed-mosque"].F2);
  await leave(s, A, 1300);
  assert.deepEqual((await read(s, "feed-mosque", 1400))["feed-mosque"], {});
});

test("a forgotten check-in ends by itself and is tidied away", async () => {
  const s = memStore();
  await park(s, A, "feed-mosque", "F2", 0);
  assert.ok((await read(s, "feed-mosque", HOURS * 3600_000 - 1))["feed-mosque"].F2);
  assert.deepEqual((await read(s, "feed-mosque", HOURS * 3600_000 + 1))["feed-mosque"], {});
  assert.equal([...s.m.keys()].filter((k) => k.startsWith("c/")).length, 0);
});

test("bad requests are refused", async () => {
  const s = memStore();
  assert.equal((await park(s, "short", "feed-mosque", "F2", 0)).status, 400);
  assert.equal((await park(s, A, "Feed With Spaces", "F2", 0)).status, 400);
  assert.equal((await park(s, A, "feed-mosque", "../x", 0)).status, 400);
  assert.equal((await handle(new Request(U), s)).status, 400);
  assert.equal((await handle(new Request(U, { method: "PUT" }), s)).status, 405);
});

test("space ids with odd characters survive the key", async () => {
  const s = memStore();
  await park(s, A, "feed-mosque", "row:3.12", 5);
  assert.ok((await read(s, "feed-mosque", 6))["feed-mosque"]["row:3.12"]);
  assert.equal(parseKey("c/zz/x/1-2-abc"), null);
});

test("cameras win; check-ins fill in what no camera sees", () => {
  const cam = new Map([["F1", { status: "free" }], ["F2", { status: "occupied" }], ["F3", { status: "unknown" }]]);
  const m = withCheckins(cam, { F1: { at: 1 }, F3: { at: 2 }, F9: { at: 3 } });
  assert.equal(m.get("F1").status, "free"); // the camera sees it empty: the driver has left
  assert.equal(m.get("F2").status, "occupied");
  assert.equal(m.get("F3").status, "occupied");
  assert.equal(m.get("F3").source, "app");
  assert.equal(m.get("F9").status, "occupied"); // a space no camera covers
  assert.equal(cam.get("F3").status, "unknown"); // the camera's map is not changed
});

test("phone side: token kept, and the server reached through fetch", async () => {
  const mem = new Map(), st = { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) };
  const t = deviceToken(st);
  assert.equal(deviceToken(st), t);
  const s = memStore();
  const fetchFn = (url, init) => handle(new Request(new URL(url, "https://x.test"), init), s, 10);
  assert.equal((await checkIn("feed-mosque", "F4", { fetchFn, token: t })).ok, true);
  assert.deepEqual(await fetchCheckins(["feed-mosque"], { fetchFn }), { "feed-mosque": { F4: { at: 10 } } });
  assert.equal(await checkOut({ fetchFn, token: t }), true);
  assert.deepEqual(await fetchCheckins(["feed-mosque"], { fetchFn }), { "feed-mosque": {} });
  // No server (local preview): nothing breaks.
  const down = async () => { throw new Error("offline"); };
  assert.equal(await checkIn("feed-mosque", "F4", { fetchFn: down, token: t }), null);
  assert.equal(await fetchCheckins(["feed-mosque"], { fetchFn: down }), null);
});
