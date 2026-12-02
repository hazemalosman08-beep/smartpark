// ===================== TESTING ONLY - REMOVE LATER =====================
// A pretend camera on one parking lot at Wayne State, so the live-lot guide
// (free spaces, "Park in space J1", the full-screen guide) can be tried
// without a real camera. It uses the sample lot plan and makes up which
// spaces are taken, changing every few seconds. Shown as "TEST" in the app.
// To remove: delete this file and the lines marked "TEST FEED" in
// src/components/SmartPark/CampusView.jsx.
import { sampleCalibration } from "./vision/lot.js";
import { placeKey, readingFrom } from "./campusFeeds.js";

export const TEST_FEED_PLACES = /wayne state/i;

function area(poly) {
  let a = 0;
  for (let i = 0; i < poly.length; i += 1) { const q = poly[(i + 1) % poly.length]; a += poly[i].x * q.y - q.x * poly[i].y; }
  return Math.abs(a / 2);
}

/** A test feed on a random real-sized lot of the place (named lots first), or null. */
export function makeTestFeed(osm, rand = Math.random) {
  if (!osm || !TEST_FEED_PLACES.test(osm.name || "")) return null;
  const lots = osm.parking.filter((l) => !l.space && !l.point && !/multi|underground|rooftop/.test(l.kind || "") && l.outer?.length >= 4 && l.inComplex !== false && area(l.outer) > 1500 && area(l.outer) < 40000);
  const named = lots.filter((l) => l.name);
  const pool = named.length ? named : lots;
  if (!pool.length) return null;
  // ?testlot=Lot%2031 in the address picks that lot instead of a random one.
  let want = "";
  try { want = new URLSearchParams(globalThis.location?.search || "").get("testlot") || ""; } catch { /* no address */ }
  const lot = (want && lots.find((l) => l.name.toLowerCase() === want.toLowerCase())) || pool[Math.floor(rand() * pool.length)];
  const calibration = { ...sampleCalibration(), sample: false };
  const taken = new Map(calibration.stalls.map((s) => [s.id, { status: rand() < 0.55 ? "occupied" : "free" }]));
  return {
    id: "test-feed", test: true, place: placeKey(osm), placeName: osm.name || "", lotId: lot.id, lotName: lot.name || "",
    calibration, aerial: false, statuses: taken, reading: readingFrom(calibration, taken), createdAt: new Date().toISOString(),
  };
}

/** A few cars arrive or leave; a fresh reading (so it never looks stale). */
export function stepTestFeed(feed, rand = Math.random) {
  const statuses = new Map(feed.statuses);
  const ids = [...statuses.keys()];
  for (let i = 0; i < 3; i += 1) {
    const id = ids[Math.floor(rand() * ids.length)];
    statuses.set(id, { status: statuses.get(id).status === "occupied" ? "free" : "occupied" });
  }
  return { ...feed, statuses, reading: readingFrom(feed.calibration, statuses) };
}
