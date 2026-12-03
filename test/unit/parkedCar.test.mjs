import test from "node:test";
import assert from "node:assert/strict";
import { clearParked, directionsUrl, getParked, parkHere, parkedAgo, updateParked, usualLot, walkBackUrl } from "../../src/lib/parkedCar.js";

const mem = (limit = Infinity) => { const m = new Map(); return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => { if (v.length > limit) throw new Error("quota"); m.set(k, v); }, removeItem: (k) => m.delete(k) }; };

test("park, read back, note, clear", () => {
  const s = mem();
  assert.equal(getParked(s), null);
  parkHere({ lat: 42.35, lon: -83.07, place: "Wayne State University", placeKey: "wsu", lotId: "way/1", lotName: "Lot 5" }, s, 1000);
  assert.equal(getParked(s).lotName, "Lot 5");
  updateParked({ note: "Level 3" }, s);
  assert.equal(getParked(s).note, "Level 3");
  clearParked(s);
  assert.equal(getParked(s), null);
});

test("the lot parked in becomes the place's usual lot", () => {
  const s = mem();
  parkHere({ lat: 1, lon: 2, placeKey: "wsu", lotId: "way/1", lotName: "Lot 5" }, s);
  parkHere({ lat: 1, lon: 2, placeKey: "wsu", lotId: "way/9", lotName: "Structure 2" }, s);
  assert.equal(usualLot("wsu", s).lotName, "Structure 2");
  assert.equal(usualLot("other", s), null);
});

test("a photo too big for storage is dropped, the spot is kept", () => {
  const s = mem(400);
  const e = parkHere({ lat: 1, lon: 2, photo: "x".repeat(1000) }, s);
  assert.equal(e.photo, "");
  assert.ok(getParked(s));
  assert.equal(parkHere({ lat: NaN, lon: 2 }, s), null);
});

test("walk-back links and times", () => {
  const car = { lat: 42.3586, lon: -83.0697 };
  assert.match(walkBackUrl(car), /google\.com\/maps\/dir\/.*destination=42\.358600,-83\.069700&travelmode=walking/);
  assert.equal(walkBackUrl(car, { app: "apple" }), "https://maps.apple.com/directions?destination=42.358600,-83.069700&mode=walking");
  // Waze cannot walk: Apple Maps on Apple devices, else Google Maps.
  assert.match(walkBackUrl(car, { app: "waze", appleDevice: true }), /^https:\/\/maps\.apple\.com\/directions/);
  assert.match(walkBackUrl(car, { app: "waze" }), /^https:\/\/www\.google\.com\/maps/);
  assert.equal(parkedAgo(0, 30 * 1000), "just now");
  assert.equal(parkedAgo(0, 25 * 60000), "25 min ago");
  assert.equal(parkedAgo(0, 3 * 3600000), "3 h ago");
  assert.equal(parkedAgo(0, 50 * 3600000), "2 days ago");
});

test("driving directions to a lot", () => {
  const lot = { lat: 42.3586, lon: -83.0697 };
  assert.match(directionsUrl(lot), /google\.com\/maps\/dir\/.*destination=42\.358600,-83\.069700&travelmode=driving/);
  assert.equal(directionsUrl(lot, { app: "apple" }), "https://maps.apple.com/directions?destination=42.358600,-83.069700&mode=driving");
  assert.equal(directionsUrl(lot, { app: "waze" }), "https://waze.com/ul?ll=42.358600,-83.069700&navigate=yes");
});
