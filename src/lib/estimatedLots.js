// Lots laid out automatically from the map (see vision/autoLayout.js), so a
// place's lots have numbered spaces drivers can check in to before anyone
// has built them by hand. Marked `estimated`: no camera and no made-up cars;
// a space is taken only when a driver checks in to it.
import { readingFrom } from "./campusFeeds.js";
import { toLatLon } from "./osm.js";
import { layoutLot, layoutToCalibration } from "./vision/autoLayout.js";

const cache = new Map(); // lot id + outline -> feed (layouts are deterministic; worth keeping)

/** The id an estimated lot is saved and checked in under (stable for the same map lot). */
export const estimatedFeedId = (lotId) => `feed-est-${String(lotId).toLowerCase().replace(/[^a-z0-9]+/g, "-")}`.slice(0, 60);

/**
 * Feeds for the surface lots on the map that no saved or built-in lot covers.
 *  osm: parsed map (parking, buildings, roads, bounds)
 *  covered: Set of lot ids already covered by another feed
 *  place: the place key the feeds belong to
 */
export function estimatedFeeds(osm, covered = new Set(), place = "") {
  if (!osm?.parking?.length || !osm.bounds) return [];
  const aisles = (osm.roads || []).filter((r) => r.service === "parking_aisle").map((r) => r.line);
  const spaces = osm.parking.filter((p) => p.space);
  const out = [];
  const seen = new Map(); // a lot mapped in several pieces: one feed per piece, ids kept apart
  for (const lot of osm.parking) {
    if (lot.space || lot.point || covered.has(String(lot.id)) || !(lot.outer?.length >= 3)) continue;
    if (lot.inComplex === false) continue; // the place's own lots, not the whole neighbourhood
    const piece = (seen.get(lot.id) || 0) + 1;
    seen.set(lot.id, piece);
    if (lot.kind && !/^(surface|street_side|lane)$/.test(lot.kind)) continue; // garages: floors a map can't show
    if (lot.access && /^(private|no)$/.test(lot.access)) continue;
    const key = `${lot.id}#${piece}|${lot.outer.length}|${lot.outer[0].x.toFixed(1)},${lot.outer[0].y.toFixed(1)}|${place}`;
    if (!cache.has(key)) cache.set(key, build(osm, lot, aisles, spaces, place, piece));
    const f = cache.get(key);
    if (f) out.push(f);
    if (out.length >= MAX_LOTS) break;
  }
  return out;
}

const MAX_LOTS = 60; // a big campus: enough for its lots, without stalling a phone

function build(osm, lot, aisles, spaces, place, piece = 1) {
  const layout = layoutLot(lot, { buildings: osm.buildings || [], aisles, spaces }); // only buildings reaching into the lot are looked at
  if (!layout || layout.stalls.length < 4) return null;
  const { calibration, placement } = layoutToCalibration(layout);
  const { lat, lon } = toLatLon(osm.bounds, placement.centre.x, placement.centre.y);
  return {
    id: piece > 1 ? `${estimatedFeedId(lot.id).slice(0, 56)}-p${piece}` : estimatedFeedId(lot.id),
    estimated: true,
    builtIn: true, // made by the app, not saved anywhere
    handBuilt: true,
    camera: null,
    place,
    placeName: place,
    lotId: lot.id,
    lotIds: [lot.id],
    lotName: lot.name || "Parking lot",
    estimate: { spaces: layout.stalls.length, mapCapacity: lot.capacity || null, source: layout.source },
    calibration,
    auto: { lat, lon, angle: placement.angle, flip: false, mpu: placement.mpu, pcx: placement.pcx, pcy: placement.pcy },
    reading: readingFrom(calibration, new Map(), 0),
  };
}
