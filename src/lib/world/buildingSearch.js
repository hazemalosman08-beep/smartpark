import { distM, distToLot, inRing } from "./worldHost.js";

const clean = text => String(text || "").normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase()
  .replace(/[^\p{L}\p{N}]+/gu, " ").trim().replace(/\bbldg\b/g, "building");
const valid = p => Number.isFinite(p?.[0]) && Number.isFinite(p?.[1]) && Math.abs(p[0]) <= 180 && Math.abs(p[1]) <= 85;
const other = /^(parking( garage| entrance| space)?|parking lot|bus stop|station|park|street|city|state|village|town|county|country|district|residential|neighbourhood|road|motorway|footway|path|traffic signals|suburb|water|place|postcode|house number)$/i;

function footprint(name, ring, height) {
  if (!name || ring?.length < 4 || !ring?.every(valid)) return null;
  const points = ring.slice(0, -1);
  const centre = points.reduce(([x,y], [a,b]) => [x + a / points.length, y + b / points.length], [0,0]);
  return { name, centre, shape: { ring, height: height || 10 } };
}

export function orchardBuildings(buildings, heights) {
  return buildings.flatMap(([name, ring], i) => {
    const b = footprint(name, ring, heights[i]);
    if (!b || !/\bbuilding\b/i.test(name)) return [];
    return [{ ...b, scope: "occ", detail: "Orchard Ridge · Farmington Hills", aliases: "OCC Oakland Community College Orchard Ridge" }];
  });
}

// Read the existing ODbL extract on demand, including multi-polygon buildings such as Old Main.
export function detroitBuildings(elements) {
  const out = [];
  for (const { tags, geometry, members } of elements || []) {
    if (!tags?.name || !tags.building || ["no", "parking", "garage", "garages", "ruins"].includes(tags.building)) continue;
    const outline = geometry || members?.filter(m => m.role === "outer").sort((a,b) => b.geometry?.length - a.geometry?.length)[0]?.geometry;
    if (!Array.isArray(outline)) continue;
    const ring = outline.map(p => [p?.lon, p?.lat]);
    const levels = parseInt(tags["building:levels"], 10);
    const b = footprint(tags.name, ring, levels > 0 ? Math.min(200, levels * 3.4) : 10);
    if (!b) continue;
    if (ring[0][0] !== ring.at(-1)[0] || ring[0][1] !== ring.at(-1)[1]) b.shape = null;
    const campus = tags.building === "university" || /wayne state/i.test([tags.operator, tags.name, tags.wikipedia].join(" "));
    const street = [tags["addr:housenumber"], tags["addr:street"]].filter(Boolean).join(" ");
    const aliases = [tags.short_name, tags.alt_name, tags.ref, campus && "WSU Wayne State University"].filter(Boolean).join(" ");
    const detail = [campus ? "Wayne State area" : "Detroit", street].filter(Boolean).join(" · ");
    out.push({ ...b, detail, aliases, scope: campus ? "wsu" : "detroit" });
  }
  return out;
}

// A vector feature can group many unrelated roofs. Search and taps must
// always use the individual polygon, excluding the inside of courtyards.
export function buildingParts(geometry) {
  const polygons = geometry?.type === "MultiPolygon" ? geometry.coordinates :
    geometry?.type === "Polygon" ? [geometry.coordinates] : [];
  return (Array.isArray(polygons) ? polygons : []).filter(p => Array.isArray(p) && p.length &&
    p.every(r=>Array.isArray(r) && r.length>=4 && r.every(valid)));
}
export const containsBuilding = (shape,pt) => Boolean(shape?.ring && inRing(pt,shape.ring)
  && !shape.holes?.some(r=>inRing(pt,r)));
export function clickedRoof(geometry,pt) {
  for(const [ring,...holes] of buildingParts(geometry)){
    if(containsBuilding({ring,holes},pt)) return {ring,holes};
  }
  return null;
}

// Use the vector tiles already loaded, even when the map hid a label to avoid collisions.
// For directions keep unnamed roofs near the lot too, including just off screen.
export function mapBuildings(map,nearLot=null) {
  if (!map?.getSource("world") || map.getZoom() < 13) return [];
  const out = [];
  for (const layer of ["poi", "building"]) {
    for (const f of map.querySourceFeatures("world", { sourceLayer: layer })) {
      const p = f.properties || {};
      const name = p["name:en"] || p.name;
      if (!name && !(nearLot && layer === "building" && map.getZoom() >= 14)) continue;
      const kind = String(p.class || "").replaceAll("_", " ");
      if (other.test(kind) || /^(parking|garage|garages|carport|roof|shed|ruins|construction)$/.test(p.building || kind)) continue;
      if (layer === "poi" && !/^(college|library|university|school|hospital|museum|theatre|place of worship|town hall|office|community centre|clinic|lodging)$/i.test(kind)
        && !/\b(hall|building|library|center|centre|tower|pavilion|laborator(y|ies)|gymnasium|auditorium)\b/i.test(name)) continue;
      const g = f.geometry;
      if (p.hide_3d || p.render_min_height > 0) continue;
      const add = b => {
        if (!b || (nearLot ? distToLot(b.centre,nearLot)>1000 : !map.getBounds().contains(b.centre))) return;
        out.push({ ...b, detail: "On this map", aliases: p.name, scope: "map" });
      };
      if (g?.type === "Point" && valid(g.coordinates) && name) add({name,centre:g.coordinates});
      else for(const [ring,...holes] of buildingParts(g)) {
        const b=footprint(name || "Nearest building",ring,Number(p.render_height));
        if (!b) continue;
        b.shape.holes=holes;
        add(b);
      }
    }
  }
  return out;
}

export function onlineBuildings(places) {
  return places.flatMap(p => {
    const centre = [p.centre?.lon, p.centre?.lat];
    if (!p.name || !valid(centre) || other.test(p.kind)) return [];
    return [{ name: p.name, detail: p.detail || p.kind || "OpenStreetMap", centre, scope: "online" }];
  });
}

export function findBuildings(items, text, scope, origin, limit = 100) {
  const query = clean(text);
  const terms = query.split(" ").filter(Boolean);
  const matches = [];
  for (const b of items) {
    if (scope !== "all" && scope !== b.scope) continue;
    const name = clean(b.name);
    const words = name.split(" ");
    const initials = words.map(w => w[0]).join("");
    const index = (name + " " + clean(b.aliases) + " " + clean(b.detail)).split(" ");
    const match = terms.every(t => index.some(w => t.length === 1 ? w === t : w.startsWith(t))) ||
      (query.length >= 3 && initials.endsWith(query));
    if (!match && b.scope !== "online") continue;
    const relevance = !query ? 0 : name === query ? 0 : words.includes(query) || name.startsWith(query) ? 1 :
      name.includes(query) || terms.every(t => words.some(w => w.startsWith(t))) ? 2 : match ? 3 : 4;
    const local = ["occ", "wsu"].includes(b.scope);
    const distance = distM(origin, b.centre);
    // "WSU State Hall" should prefer the building with both words in its name.
    // Campus aliases alone would otherwise match every hall at Wayne State.
    const extra = terms.filter(t => !words.some(w => w.startsWith(t))).length;
    const proximity = distance < 3000 ? distance : local ? 4000 : 5000;
    matches.push({ b, score: relevance * 1e7 + extra * 1e5 + proximity + (b.scope === "online" ? 10000 : 0) });
  }
  matches.sort((a,b) => a.score - b.score || a.b.name.localeCompare(b.b.name, undefined, { numeric: true }));
  const results = [];
  for (const { b } of matches) {
    const same = results.findIndex(r => clean(r.name) === clean(b.name) && distM(r.centre, b.centre) < 80);
    if (same >= 0) {
      if (!results[same].shape && b.shape && containsBuilding(b.shape,results[same].centre)) results[same] = b;
      continue;
    }
    results.push(b);
    if (results.length >= limit) break;
  }
  return results;
}

let detroit;
export function localIndex() {
  if (!detroit) {
    detroit = fetch(`${import.meta.env.BASE_URL}demo/wayne-state-osm.json`)
      .then(r => r.json()).then(data => detroitBuildings(data.elements))
      .catch(error => { detroit = null; throw error; });
  }
  return detroit;
}
