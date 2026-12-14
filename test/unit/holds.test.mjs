import test from "node:test";
import assert from "node:assert/strict";
import { MAX_SECONDS, PER_HOUR, handle } from "../../netlify/functions/holds.mjs";
import { fetchHolds, heldByOthers, holdSpace } from "../../src/lib/holds.js";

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
const U = "https://x.test/.netlify/functions/holds";
const A = "a".repeat(48), B = "b".repeat(48);
const hold = (s, token, spaceId, now, seconds = 120) => handle(new Request(U, { method: "POST", body: JSON.stringify({ token, feedId: "feed-mosque", spaceId, seconds }) }), s, now);
const read = async (s, token, now) => (await (await handle(new Request(`${U}?feeds=feed-mosque`, { headers: { "x-device-token": token } }), s, now)).json()).feeds["feed-mosque"];

test("a held space is refused to another driver, not to the holder", async () => {
  const s = memStore();
  assert.equal((await hold(s, A, "F2", 1000)).status, 200);
  assert.equal((await hold(s, B, "F2", 2000)).status, 409);
  assert.equal((await hold(s, A, "F2", 3000)).status, 200);
  assert.deepEqual(await read(s, B, 4000), { F2: { until: 3000 + 120000, mine: false } });
  assert.equal((await read(s, A, 4000)).F2.mine, true);
  assert.equal(JSON.stringify([...s.m.entries()]).includes(A), false); // the token is never stored
});

test("holds expire, one per device, capped length, rate limited", async () => {
  const s = memStore();
  await hold(s, A, "F2", 0, 99999);
  assert.equal((await read(s, B, 1000)).F2.until, MAX_SECONDS * 1000);
  await hold(s, A, "F3", 2000);
  assert.deepEqual(Object.keys(await read(s, B, 3000)), ["F3"]); // moved
  assert.deepEqual(await read(s, B, 2000 + 121000), {}); // expired
  for (let i = 0; i < PER_HOUR; i += 1) await hold(s, B, `X${i}`, 10_000 + i);
  assert.equal((await hold(s, B, "Y", 20_000)).status, 429);
});

test("client: hold, fetch, others' holds", async () => {
  const s = memStore();
  const fetchFn = (url, init = {}) => handle(new Request(new URL(url, "https://x.test"), init), s, 5000);
  assert.equal((await holdSpace("feed-mosque", "F9", 60, { fetchFn, token: A })).ok, true);
  const r = await holdSpace("feed-mosque", "F9", 60, { fetchFn, token: B });
  assert.equal(r.taken, true);
  const h = await fetchHolds(["feed-mosque"], { fetchFn, token: B });
  assert.deepEqual([...heldByOthers(h, 5000)], ["feed-mosque|F9"]);
  assert.equal(await holdSpace("x", "y", 1, { fetchFn: () => { throw new Error("offline"); } }), null);
});
