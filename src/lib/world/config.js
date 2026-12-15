// The campus map's providers (search, map data) in one place. SmartPark World
// (public/smartpark-world) has its own settings in public/smartpark-world/config.js.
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
// - Recheck each provider's terms and capacity before launch.

const env = (typeof import.meta !== "undefined" && import.meta.env) || {};
const list = (v) => String(v || "").split(",").map((s) => s.trim()).filter(Boolean);

export const worldConfig = {
  photon: env.VITE_PHOTON_URL || "https://photon.komoot.io/api/",
  photonIsPublicDemo: !env.VITE_PHOTON_URL,
  overpass: list(env.VITE_OVERPASS_URLS).length ? list(env.VITE_OVERPASS_URLS) : [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://maps.mail.ru/osm/tools/overpass/api/interpreter",
  ],
  osmApi: env.VITE_OSM_API_URL || "https://api.openstreetmap.org/api/0.6/map",
};
