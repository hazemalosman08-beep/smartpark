import test from "node:test";
import assert from "node:assert/strict";
import { getAccount, saveAccount, signOut, validateProfile } from "../../src/lib/account.js";
import { COUNTRIES } from "../../src/lib/countries.js";
import { STATES } from "../../src/lib/usStates.js";

const store = () => { const m = new Map(); return { m, getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) }; };
const lists = { countries: COUNTRIES, states: STATES };

test("sign-up checks: username, country, and a state only for the US", () => {
  assert.deepEqual(validateProfile({ username: "hazem_1", country: "SY" }, lists), {});
  assert.ok(validateProfile({ username: "ab", country: "SY" }, lists).username, "too short");
  assert.ok(validateProfile({ username: "no spaces", country: "SY" }, lists).username);
  assert.ok(validateProfile({ username: "driver", country: "" }, lists).country);
  assert.ok(validateProfile({ username: "driver", country: "US" }, lists).state, "US needs a state");
  assert.deepEqual(validateProfile({ username: "driver", country: "US", state: "MI" }, lists), {});
  assert.ok(validateProfile({ username: "driver", country: "US", state: "ZZ" }, lists).state);
});

test("saving sets the search filter and permit; signing out keeps them", () => {
  const s = store();
  const acc = saveAccount({ username: " Driver ", country: "US", state: "MI", permit: true }, s);
  assert.equal(acc.username, "driver");
  assert.deepEqual(getAccount(s), acc);
  assert.equal(s.getItem("smartpark.country"), "US");
  assert.equal(s.getItem("smartpark.state"), "MI");
  assert.equal(s.getItem("smartpark.permit"), "1");
  saveAccount({ ...acc, country: "SY", state: "MI" }, s);
  assert.equal(getAccount(s).state, "", "state only for the US");
  signOut(s);
  assert.equal(getAccount(s), null);
  assert.equal(s.getItem("smartpark.country"), "SY");
});
