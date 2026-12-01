import test from "node:test";
import assert from "node:assert/strict";
import { addRecent, isSaved, MAX_RECENT, readPlaces, removeRecent, toggleSaved } from "../../src/lib/savedPlaces.js";

const store = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };
const place = (n, extra = {}) => ({ name: `Place ${n}`, detail: "Detroit, MI", bounds: { minlat: n, maxlat: n + 0.01, minlon: 1, maxlon: 1.01 }, centre: { lat: n, lon: 1 }, osm: { type: "way", id: n }, ...extra });

test("recent: newest first, no duplicates, capped, kept across visits", () => {
  const s = store();
  let l = readPlaces(s);
  for (let i = 1; i <= MAX_RECENT + 2; i += 1) l = addRecent(l, place(i), s);
  l = addRecent(l, place(4), s);
  assert.equal(l.recent.length, MAX_RECENT);
  assert.equal(l.recent[0].name, "Place 4");
  assert.equal(l.recent.filter((p) => p.name === "Place 4").length, 1);
  assert.deepEqual(readPlaces(s), l, "read back from storage");
  l = removeRecent(l, place(4), s);
  assert.ok(!l.recent.some((p) => p.name === "Place 4"));
});

test("saved: star and unstar; only what is needed to reopen is kept", () => {
  const s = store();
  let l = toggleSaved(readPlaces(s), place(1, { huge: "x".repeat(1000) }), s);
  assert.ok(isSaved(l, place(1)));
  assert.equal(l.saved[0].huge, undefined);
  assert.deepEqual(Object.keys(l.saved[0].bounds), ["minlat", "maxlat", "minlon", "maxlon"]);
  l = toggleSaved(l, place(1), s);
  assert.ok(!isSaved(l, place(1)));
});

test("broken or blocked storage: empty lists, no crash", () => {
  assert.deepEqual(readPlaces({ getItem: () => "{bad json" }), { saved: [], recent: [] });
  const blocked = { getItem: () => { throw new Error("blocked"); }, setItem: () => { throw new Error("blocked"); } };
  const l = addRecent(readPlaces(blocked), place(1), blocked);
  assert.equal(l.recent.length, 1, "still works for this visit");
});
