// Staff sign-in, shared by the Netlify functions. Netlify Blobs only; no
// outside service. Store "staff":
//   u/<hash of email>   -> { email, name, role: "owner" | "staff", salt, hash, iter, ver, createdAt }
//   s/<hash of token>   -> { email, ver, exp }          (a signed-in device)
//   i/<hash of code>    -> { email, exp, by }           (an invite from the owner)
//   f/<hash of key>     -> { n, until }                 (failed attempts, for lockout)
// Passwords are kept only as PBKDF2-SHA256 hashes; tokens and codes only as SHA-256 hashes.

export const PBKDF2_ITER = 600_000; // OWASP 2023 guidance for PBKDF2-HMAC-SHA256
export const SESSION_DAYS = 30;
export const INVITE_DAYS = 7;
const MAX_FAILS = 5;
const LOCK_MS = 15 * 60_000;

const enc = new TextEncoder();
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");
export async function sha256(text) {
  return hex(await crypto.subtle.digest("SHA-256", enc.encode(String(text))));
}
export function randomToken(bytes = 32) {
  const b = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...b)).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}
// Easy to read out or type: no 0/O, 1/I/L.
export function inviteCode() {
  const A = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
  const b = crypto.getRandomValues(new Uint8Array(12));
  const s = [...b].map((x) => A[x % A.length]).join("");
  return `${s.slice(0, 4)}-${s.slice(4, 8)}-${s.slice(8, 12)}`;
}
export async function hashPassword(password, salt, iter = PBKDF2_ITER) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: enc.encode(salt), iterations: iter }, key, 256));
}
/** Same-length strings compared without an early exit. */
export function sameText(a, b) {
  a = String(a); b = String(b);
  let d = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) d |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return d === 0;
}

export const normEmail = (e) => String(e || "").trim().toLowerCase();
export const EMAIL = /^[^\s@]{1,64}@[^\s@]{1,190}\.[^\s@]{2,}$/;
export const passwordProblem = (p) => (typeof p !== "string" || p.length < 10 ? "Use at least 10 characters." : p.length > 200 ? "That password is too long." : null);

export const userKey = async (email) => `u/${(await sha256(normEmail(email))).slice(0, 40)}`;
export async function getUser(store, email) { return store.get(await userKey(email), { type: "json" }); }

export async function newUser(email, password, role, name = "") {
  const salt = randomToken(16);
  return { email: normEmail(email), name: String(name || "").trim().slice(0, 80), role, salt, iter: PBKDF2_ITER, hash: await hashPassword(password, salt), ver: 1, createdAt: new Date().toISOString() };
}
export async function checkPassword(user, password) {
  if (!user || typeof password !== "string") return false;
  return sameText(await hashPassword(password, user.salt, user.iter || PBKDF2_ITER), user.hash);
}

// ---- lockout after repeated failures (per email, and for the setup code) ----
export async function locked(store, key, now = Date.now()) {
  const f = await store.get(`f/${(await sha256(key)).slice(0, 40)}`, { type: "json" });
  return Boolean(f && f.until && f.until > now);
}
export async function failed(store, key, now = Date.now()) {
  const k = `f/${(await sha256(key)).slice(0, 40)}`;
  const f = (await store.get(k, { type: "json" })) || { n: 0 };
  const n = (f.until && f.until <= now ? 0 : f.n) + 1;
  await store.setJSON(k, n >= MAX_FAILS ? { n: 0, until: now + LOCK_MS } : { n, until: 0 });
}
export async function cleared(store, key) { await store.delete(`f/${(await sha256(key)).slice(0, 40)}`); }

// ---- sessions ----
export async function startSession(store, user, now = Date.now()) {
  const token = randomToken(32);
  await store.setJSON(`s/${await sha256(token)}`, { email: user.email, ver: user.ver, exp: now + SESSION_DAYS * 86_400_000 });
  return token;
}
export const bearer = (req) => (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "").trim();

/** The signed-in staff member for this request, or null. */
export async function staffFromRequest(req, store, now = Date.now()) {
  const token = bearer(req);
  if (!/^[A-Za-z0-9_-]{30,100}$/.test(token)) return null;
  const s = await store.get(`s/${await sha256(token)}`, { type: "json" });
  if (!s || s.exp < now) return null;
  const u = await getUser(store, s.email);
  if (!u || u.ver !== s.ver) return null; // removed, or password changed since
  return { email: u.email, name: u.name, role: u.role };
}
