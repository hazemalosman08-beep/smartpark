// Staff sign-in on this device (see netlify/functions/staff.mjs).
// The session token is kept in this browser; the server checks it on every
// staff request, so removing someone or resetting a password signs them out.
const API = "/.netlify/functions/staff";
const KEY = "smartpark.staffSession";
const listeners = new Set();

function read() {
  try { const s = JSON.parse(localStorage.getItem(KEY) || "null"); return s?.token && s?.user ? s : null; } catch { return null; }
}
function write(s) {
  try { if (s) localStorage.setItem(KEY, JSON.stringify(s)); else localStorage.removeItem(KEY); } catch { /* storage blocked */ }
  for (const f of listeners) f(s?.user || null);
}

/** The signed-in staff member on this device: { email, name, role } or null. */
export const getStaff = () => read()?.user || null;
export function onStaffChange(fn) {
  listeners.add(fn);
  const onStorage = (e) => { if (e.key === KEY) fn(getStaff()); };
  window.addEventListener("storage", onStorage);
  return () => { listeners.delete(fn); window.removeEventListener("storage", onStorage); };
}
/** Headers for a staff request, or {} when signed out. */
export const staffHeaders = () => { const s = read(); return s ? { authorization: `Bearer ${s.token}` } : {}; };

async function call(body, fetchImpl = fetch) {
  let r;
  try {
    r = await fetchImpl(API, { method: "POST", headers: { "content-type": "application/json", ...staffHeaders() }, body: JSON.stringify(body) });
  } catch {
    throw new Error("Can't reach SmartPark. Check your connection and try again.");
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(data.error || `Something went wrong (${r.status}).`);
  return data;
}
const signedIn = (d) => { write({ token: d.token, user: d.user }); return d.user; };

export const signIn = (email, password, f) => call({ action: "login", email, password }, f).then(signedIn);
export const setupOwner = (code, email, password, name, f) => call({ action: "setup", code, email, password, name }, f).then(signedIn);
export const joinStaff = (code, email, password, name, f) => call({ action: "join", code, email, password, name }, f).then(signedIn);
export async function signOut(f) {
  try { await call({ action: "logout" }, f); } catch { /* signed out here anyway */ }
  write(null);
}
export const inviteStaff = (email, f) => call({ action: "invite", email }, f);
export const removeStaff = (email, f) => call({ action: "remove", email }, f);

async function getJSON(q, fetchImpl = fetch) {
  const r = await fetchImpl(`${API}${q}`, { headers: staffHeaders(), cache: "no-store" });
  const data = await r.json().catch(() => ({}));
  return { r, data };
}
export async function staffStatus(f) {
  try { const { r, data } = await getJSON("", f); return r.ok ? data : null; } catch { return null; }
}
export async function listStaff(f) {
  const { r, data } = await getJSON("?list", f);
  if (!r.ok) throw new Error(data.error || `Something went wrong (${r.status}).`);
  return data;
}
/** Checks the session with the server: signed out here if it was ended there. Offline keeps it. */
export async function refreshStaff(f) {
  if (!read()) return null;
  try {
    const { r, data } = await getJSON("?me", f);
    if (r.status === 401) { write(null); return null; }
    if (r.ok && data.user) { const s = read(); if (s) write({ ...s, user: data.user }); return data.user; }
  } catch { /* offline: keep the session */ }
  return getStaff();
}
