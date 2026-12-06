// Lots built into the app itself: they ship with the site, so every phone
// and browser shows them, whatever is saved on the device or the server.
//
// Muslim Community Mosque, Farmington Hills, MI: the lot built by hand
// (front rows and the east lot), placed on the mosque's two lots as mapped
// on OpenStreetMap (way/963072837, the 105-space front lot, and
// way/461598271, the east lot), checked against the real map data.
import { buildLot, MOSQUE_PRESET } from "./vision/lotBuilder.js";

let cache = null;
export function builtInLots() {
  if (cache) return cache;
  cache = [{
    id: "feed-mosque-builtin",
    builtIn: true,
    handBuilt: true,
    aerial: true,
    camera: null,
    reading: null,
    place: "Muslim Community Mosque",
    placeName: "Muslim Community Mosque",
    lotId: "way/461598271",
    lotIds: ["way/461598271", "way/963072837"],
    lotName: "Mosque parking",
    calibration: buildLot(MOSQUE_PRESET),
    auto: { lat: 42.49948284, lon: -83.40004685, angle: -0.0483693359, flip: false, mpu: 1.616, pcx: 77.3409864874, pcy: 55.4413345196 },
    createdAt: "2026-12-06T00:00:00.000Z",
  }];
  return cache;
}

/** Built-in lots not already covered by a lot saved on this device or the server (that one wins). */
export function builtInsFor(feeds) {
  const covered = new Set(feeds.filter((f) => f.handBuilt).flatMap((f) => [f.lotId, ...(f.lotIds || [])].map(String)));
  return builtInLots().filter((b) => !b.lotIds.some((id) => covered.has(id)));
}
