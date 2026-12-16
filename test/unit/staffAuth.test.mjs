import test from "node:test";
import assert from "node:assert/strict";
import { handle } from "../../netlify/functions/staff.mjs";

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
const U = "https://x.test/.netlify/functions/staff";
const CODE = "correct-horse-battery";
const ENV = { STAFF_SETUP_CODE: CODE };
const post = (s, body, token, env = ENV) => handle(new Request(U, { method: "POST", headers: token ? { authorization: `Bearer ${token}` } : {}, body: JSON.stringify(body) }), s, env);
const get = (s, q = "", token, env = ENV) => handle(new Request(`${U}${q}`, { headers: token ? { authorization: `Bearer ${token}` } : {} }), s, env);
const OWNER = { email: "Owner@Example.com", password: "owner password 1", name: "Hazem" };

test("the owner account needs the setup code from Netlify", async () => {
  const s = memStore();
  assert.deepEqual(await (await get(s)).json(), { ownerExists: false, setupReady: true });
  assert.equal((await post(s, { action: "setup", ...OWNER, code: CODE }, null, {})).status, 503); // not configured
  assert.equal((await post(s, { action: "setup", ...OWNER, code: "wrong code here" })).status, 403);
  assert.equal((await post(s, { action: "setup", ...OWNER, password: "short", code: CODE })).status, 400);
  const r = await post(s, { action: "setup", ...OWNER, code: CODE });
  assert.equal(r.status, 200);
  const { token, user } = await r.json();
  assert.deepEqual(user, { email: "owner@example.com", name: "Hazem", role: "owner" });
  assert.equal((await (await get(s, "?me", token)).json()).user.role, "owner");
  assert.equal((await (await get(s)).json()).ownerExists, true);
  // Nothing secret is stored in the clear.
  const all = [...s.m.values()].join(" ");
  for (const secret of [OWNER.password, token, CODE]) assert.equal(all.includes(secret), false);
});

test("sign in, wrong passwords lock the account for a while, sign out ends the session", async () => {
  const s = memStore();
  await post(s, { action: "setup", ...OWNER, code: CODE });
  assert.equal((await post(s, { action: "login", email: OWNER.email, password: "nope nope nope" })).status, 401);
  assert.equal((await post(s, { action: "login", email: "nobody@example.com", password: "whatever123" })).status, 401);
  const ok = await (await post(s, { action: "login", email: " OWNER@example.com ", password: OWNER.password })).json();
  assert.ok(ok.token);
  for (let i = 0; i < 5; i += 1) await post(s, { action: "login", email: OWNER.email, password: "bad password!" });
  assert.equal((await post(s, { action: "login", email: OWNER.email, password: OWNER.password })).status, 429);
  assert.equal((await post(s, { action: "logout" }, ok.token)).status, 200);
  assert.equal((await get(s, "?me", ok.token)).status, 401);
});

test("the owner invites staff; staff can't manage staff; removed staff are signed out", async () => {
  const s = memStore();
  const { token: own } = await (await post(s, { action: "setup", ...OWNER, code: CODE })).json();
  assert.equal((await post(s, { action: "invite", email: "lot@example.com" })).status, 401);
  const inv = await (await post(s, { action: "invite", email: "Lot@Example.com" }, own)).json();
  assert.match(inv.code, /^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/);
  assert.equal((await post(s, { action: "join", code: inv.code, email: "other@example.com", password: "staff password" })).status, 403);
  const j = await post(s, { action: "join", code: inv.code.toLowerCase(), email: "lot@example.com", password: "staff password", name: "Sam" });
  assert.equal(j.status, 200);
  const { token: staff, user } = await j.json();
  assert.equal(user.role, "staff");
  assert.equal((await post(s, { action: "join", code: inv.code, email: "lot@example.com", password: "staff password" })).status, 403); // used up
  assert.equal((await post(s, { action: "invite", email: "x@example.com" }, staff)).status, 403);
  assert.equal((await get(s, "?list", staff)).status, 403);
  const list = await (await get(s, "?list", own)).json();
  assert.deepEqual(list.staff.map((x) => [x.email, x.role]), [["owner@example.com", "owner"], ["lot@example.com", "staff"]]);
  assert.equal((await post(s, { action: "remove", email: "owner@example.com" }, own)).status, 400);
  assert.equal((await post(s, { action: "remove", email: "lot@example.com" }, own)).status, 200);
  assert.equal((await get(s, "?me", staff)).status, 401);
});

test("the setup code resets a forgotten owner password and signs out old devices", async () => {
  const s = memStore();
  const { token: old } = await (await post(s, { action: "setup", ...OWNER, code: CODE })).json();
  assert.equal((await post(s, { action: "setup", ...OWNER, email: "someone@else.com", code: CODE })).status, 409);
  const r = await post(s, { action: "setup", ...OWNER, password: "a brand new password", code: CODE });
  assert.equal(r.status, 200);
  assert.equal((await get(s, "?me", old)).status, 401);
  assert.equal((await post(s, { action: "login", email: OWNER.email, password: "a brand new password" })).status, 200);
});
