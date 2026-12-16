// Staff accounts. Only signed-in staff can use the staff tools.
//
// The first account is the owner's. It is created with the setup code, a secret
// the owner sets once in Netlify (Site configuration → Environment variables →
// STAFF_SETUP_CODE). The same code also resets the owner's password if it is
// forgotten. The owner then invites the other staff from the app.
//
//   GET  /.netlify/functions/staff                       -> { ownerExists, setupReady }
//   GET  /.netlify/functions/staff?me   (Bearer)         -> { user }
//   GET  /.netlify/functions/staff?list (Bearer, owner)  -> { staff: [...], invites: [...] }
//   POST { action: "setup",  code, email, password, name } -> { token, user }   (also resets the owner's password)
//   POST { action: "login",  email, password }             -> { token, user }
//   POST { action: "join",   code, email, password, name } -> { token, user }   (with an invite)
//   POST { action: "logout" }                    (Bearer)  -> { ok }
//   POST { action: "invite", email }      (Bearer, owner)  -> { code, email, exp }
//   POST { action: "remove", email }      (Bearer, owner)  -> { ok }
import { getStore } from "@netlify/blobs";
import {
  EMAIL, INVITE_DAYS, bearer, checkPassword, cleared, failed, getUser, inviteCode, locked, newUser,
  normEmail, passwordProblem, sameText, sha256, staffFromRequest, startSession, userKey,
} from "../shared/staffAuth.mjs";

const json = (body, status = 200) => new Response(JSON.stringify(body), {
  status, headers: { "content-type": "application/json", "cache-control": "no-store" },
});
const pub = (u) => ({ email: u.email, name: u.name || "", role: u.role });
const WRONG = "Wrong email or password.";
const LOCKED = "Too many tries. Wait 15 minutes and try again.";

async function owner(store) {
  for (const b of (await store.list({ prefix: "u/" })).blobs) {
    const u = await store.get(b.key, { type: "json" });
    if (u?.role === "owner") return u;
  }
  return null;
}

export async function handle(req, store, env = {}) {
  const url = new URL(req.url);
  const setupCode = String(env.STAFF_SETUP_CODE || "");
  try {
    if (req.method === "GET") {
      if (url.searchParams.has("me")) {
        const me = await staffFromRequest(req, store);
        return me ? json({ user: me }) : json({ error: "Not signed in." }, 401);
      }
      if (url.searchParams.has("list")) {
        const me = await staffFromRequest(req, store);
        if (!me) return json({ error: "Not signed in." }, 401);
        if (me.role !== "owner") return json({ error: "Only the owner can see staff accounts." }, 403);
        const staff = [];
        for (const b of (await store.list({ prefix: "u/" })).blobs) { const u = await store.get(b.key, { type: "json" }); if (u) staff.push({ ...pub(u), createdAt: u.createdAt }); }
        const now = Date.now(), invites = [];
        for (const b of (await store.list({ prefix: "i/" })).blobs) {
          const i = await store.get(b.key, { type: "json" });
          if (!i) continue;
          if (i.exp < now) { await store.delete(b.key); continue; }
          invites.push({ email: i.email, exp: i.exp });
        }
        staff.sort((a, b) => (a.role === "owner" ? -1 : b.role === "owner" ? 1 : a.email.localeCompare(b.email)));
        return json({ staff, invites });
      }
      return json({ ownerExists: Boolean(await owner(store)), setupReady: setupCode.length >= 12 });
    }
    if (req.method !== "POST") return json({ error: "method not allowed" }, 405);
    const text = await req.text();
    if (text.length > 4000) return json({ error: "too big" }, 413);
    let body;
    try { body = JSON.parse(text); } catch { return json({ error: "bad json" }, 400); }
    const action = body?.action;
    const email = normEmail(body?.email);

    if (action === "setup") {
      if (setupCode.length < 12) return json({ error: "Staff sign-in isn't set up yet: add STAFF_SETUP_CODE (12+ characters) in Netlify's environment variables." }, 503);
      if (await locked(store, "setup")) return json({ error: LOCKED }, 429);
      if (!sameText(String(body.code || "").trim(), setupCode)) { await failed(store, "setup"); return json({ error: "That setup code is wrong." }, 403); }
      if (!EMAIL.test(email)) return json({ error: "Enter a valid email." }, 400);
      const bad = passwordProblem(body.password);
      if (bad) return json({ error: bad }, 400);
      const old = await owner(store);
      if (old && old.email !== email) return json({ error: `The owner account is ${old.email}. Use that email to reset its password.` }, 409);
      const taken = await getUser(store, email);
      if (taken && taken.role !== "owner") return json({ error: "That email is a staff account. Use another email for the owner." }, 409);
      const u = await newUser(email, body.password, "owner", body.name || old?.name);
      if (old) u.ver = (old.ver || 1) + 1; // a reset signs out the owner's other devices
      if (old) u.createdAt = old.createdAt;
      await store.setJSON(await userKey(email), u);
      await cleared(store, "setup");
      return json({ token: await startSession(store, u), user: pub(u) });
    }

    if (action === "login") {
      if (!email) return json({ error: WRONG }, 401);
      if (await locked(store, `login:${email}`)) return json({ error: LOCKED }, 429);
      const u = await getUser(store, email);
      if (!(await checkPassword(u, body.password))) { await failed(store, `login:${email}`); return json({ error: WRONG }, 401); }
      await cleared(store, `login:${email}`);
      return json({ token: await startSession(store, u), user: pub(u) });
    }

    if (action === "join") {
      const code = String(body.code || "").trim().toUpperCase();
      if (await locked(store, `join:${email}`)) return json({ error: LOCKED }, 429);
      const key = `i/${await sha256(code)}`;
      const inv = /^[A-Z0-9]{4}-[A-Z0-9]{4}-[A-Z0-9]{4}$/.test(code) ? await store.get(key, { type: "json" }) : null;
      if (!inv || inv.exp < Date.now() || inv.email !== email) { await failed(store, `join:${email}`); return json({ error: "That invite code doesn't match this email, or it has expired." }, 403); }
      const bad = passwordProblem(body.password);
      if (bad) return json({ error: bad }, 400);
      if (await getUser(store, email)) return json({ error: "That email already has an account. Sign in instead." }, 409);
      const u = await newUser(email, body.password, "staff", body.name);
      await store.setJSON(await userKey(email), u);
      await store.delete(key);
      await cleared(store, `join:${email}`);
      return json({ token: await startSession(store, u), user: pub(u) });
    }

    if (action === "logout") {
      const t = bearer(req);
      if (t) await store.delete(`s/${await sha256(t)}`);
      return json({ ok: true });
    }

    const me = await staffFromRequest(req, store);
    if (!me) return json({ error: "Not signed in." }, 401);
    if (me.role !== "owner") return json({ error: "Only the owner can manage staff." }, 403);

    if (action === "invite") {
      if (!EMAIL.test(email)) return json({ error: "Enter a valid email." }, 400);
      if (await getUser(store, email)) return json({ error: "That email already has an account." }, 409);
      for (const b of (await store.list({ prefix: "i/" })).blobs) { const i = await store.get(b.key, { type: "json" }); if (i?.email === email) await store.delete(b.key); }
      const code = inviteCode();
      const exp = Date.now() + INVITE_DAYS * 86_400_000;
      await store.setJSON(`i/${await sha256(code)}`, { email, exp, by: me.email });
      return json({ code, email, exp });
    }
    if (action === "remove") {
      if (email === me.email) return json({ error: "You can't remove the owner account." }, 400);
      const u = await getUser(store, email);
      if (u) await store.delete(await userKey(email)); // its devices are signed out on their next request
      for (const b of (await store.list({ prefix: "i/" })).blobs) { const i = await store.get(b.key, { type: "json" }); if (i?.email === email) await store.delete(b.key); }
      return json({ ok: true });
    }
    return json({ error: "unknown action" }, 400);
  } catch (e) {
    return json({ error: "server error", detail: String(e?.message || e).slice(0, 200) }, 500);
  }
}

export default async (req) => handle(req, getStore({ name: "staff", consistency: "strong" }), { STAFF_SETUP_CODE: process.env.STAFF_SETUP_CODE });
