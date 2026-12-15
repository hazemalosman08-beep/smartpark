// SmartPark World: map, search and data providers in one place.
//
// Everything here is public configuration (no secret keys: anything in a
// client file can be read by anyone). Production values come from build-time
// environment variables (VITE_*), so no code change is needed to switch.
//
// Before launch:
// - photon: the public demo at photon.komoot.io is for occasional testing
//   only. Point VITE_PHOTON_URL at our own self-hosted Photon (worldwide
//   OpenStreetMap index) or at a contracted worldwide geocoder.
// - overpass: the public Overpass servers are shared and rate-limited. Point
//   VITE_OVERPASS_URLS at our own Overpass instance for production traffic.
// - imagery: none is configured. Only add imagery we hold rights to analyse
//   and display (e.g. our own drone photos or a licensed orthophoto), with its
//   credit. Never sample third-party display tiles.
// - Recheck each provider's terms and capacity before launch.

const env = (typeof import.meta !== "undefined" && import.meta.env) || {};
const list = (v) => String(v || "").split(",").map((s) => s.trim()).filter(Boolean);

export const worldConfig = {
  // Default place for the Explore map.
  defaultPlace: {
    id: "W234932718",
    name: "Oakland Community College at Orchard Ridge",
    detail: "Oakland Drive, Farmington Hills, Michigan, United States",
    kind: "college",
    // Photon's extent for OSM way 234932718.
    bounds: { minlon: -83.3778761, maxlat: 42.4954056, maxlon: -83.3586778, minlat: 42.4909294 },
    centre: { lat: 42.4931516, lon: -83.3682614 },
    area: true,
    osm: { type: "way", id: 234932718 },
    state: "Michigan",
    country: "United States",
    countryCode: "US",
  },
  photon: env.VITE_PHOTON_URL || "https://photon.komoot.io/api/",
  photonIsPublicDemo: !env.VITE_PHOTON_URL,
  overpass: list(env.VITE_OVERPASS_URLS).length ? list(env.VITE_OVERPASS_URLS) : [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  ],
  osmApi: env.VITE_OSM_API_URL || "https://api.openstreetmap.org/api/0.6/map",
  attribution: {
    map: { text: "© OpenStreetMap contributors", href: "https://www.openstreetmap.org/copyright", licence: "ODbL" },
    search: { text: "Search by Photon (komoot), data © OpenStreetMap contributors", href: "https://photon.komoot.io" },
  },
  // Licensed imagery only: [{ name, url, credit, commercialUse: true, analysisAllowed: true }].
  imagery: [],
};
