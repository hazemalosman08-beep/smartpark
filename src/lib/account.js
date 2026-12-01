// The driver's account. For now it lives on this device only (localStorage,
// no password): the sign-up screen says so. When a sign-in service is
// connected (Supabase is planned), the same profile is stored there and the
// rest of the app does not change: it only reads getAccount() and listens
// for "smartpark-account".
//
// The profile also sets the app's own preferences: country and state (the
// search filter) and the parking permit (which lots are allowed).
const KEY = "smartpark-account-v1";
const EVENT = "smartpark-account";
const PREFS = { country: "smartpark.country", state: "smartpark.state", permit: "smartpark.permit" };

export const USERNAME = /^[a-z0-9_.]{3,20}$/;

/** Problems with a profile, by field ({} when it is fine). */
export function validateProfile(p, { countries = null, states = null } = {}) {
  const errors = {};
  const u = String(p?.username || "").trim().toLowerCase();
  if (!u) errors.username = "Pick a username.";
  else if (!USERNAME.test(u)) errors.username = "3–20 characters: letters, numbers, _ and . only.";
  if (!p?.country) errors.country = "Choose your country.";
  else if (countries && !countries.some((c) => c.code === p.country)) errors.country = "Choose a country from the list.";
  if (p?.country === "US") {
    if (!p.state) errors.state = "Choose your state.";
    else if (states && !states.some((s) => s.code === p.state)) errors.state = "Choose a state from the list.";
  }
  if (p?.name && String(p.name).length > 60) errors.name = "60 characters at most.";
  return errors;
}

export function getAccount(storage = globalThis.localStorage) {
  try { const v = JSON.parse(storage?.getItem(KEY) || "null"); return v && v.username ? v : null; } catch { return null; }
}

function announce() {
  try { globalThis.dispatchEvent?.(new Event(EVENT)); } catch { /* no window (tests) */ }
}

/** Create or update the account; also sets country, state and permit. */
export function saveAccount(profile, storage = globalThis.localStorage) {
  const acc = {
    username: String(profile.username).trim().toLowerCase(),
    name: String(profile.name || "").trim(),
    country: profile.country,
    state: profile.country === "US" ? profile.state : "",
    permit: Boolean(profile.permit),
    home: profile.home || null,
    createdAt: profile.createdAt || new Date().toISOString(),
    storage: "device",
  };
  try {
    storage?.setItem(KEY, JSON.stringify(acc));
    storage?.setItem(PREFS.country, acc.country);
    storage?.setItem(PREFS.state, acc.state);
    storage?.setItem(PREFS.permit, acc.permit ? "1" : "0");
  } catch { /* blocked */ }
  announce();
  return acc;
}

export function signOut(storage = globalThis.localStorage) {
  try { storage?.removeItem(KEY); } catch { /* blocked */ }
  announce();
}

export function onAccountChange(fn) {
  globalThis.addEventListener?.(EVENT, fn);
  globalThis.addEventListener?.("storage", fn); // another tab
  return () => { globalThis.removeEventListener?.(EVENT, fn); globalThis.removeEventListener?.("storage", fn); };
}
