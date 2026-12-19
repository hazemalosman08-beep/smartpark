// The two sections of the Muslim Community Mosque car park, Farmington Hills.
// Driveway follows the service road in OpenFreeMap / OpenMapTiles tile
// 14/4396/6051 (© OpenStreetMap contributors, ODbL 1.0, see siteBuildings.js).
// The link is a map annotation and a simulation input, never evidence of vacancy.
import { osmIdOf } from "./lotDrafts.js";
import { distM, distToLot, inRing, lotPoint } from "./worldHost.js";
import { siteBuildings } from "./siteBuildings.js";
import { stillPermitted } from "../availability.js";

export const mosque = siteBuildings.find((b) => b.demoFeedId === "feed-mosque-builtin");
export const front = "way/963072837",
  east = "way/461598271";
export const mosqueLots = [
  { id: front, name: "Mosque · Front lot", pos: [-83.40091, 42.49952] },
  { id: east, name: "Mosque · East lot", pos: [-83.39955, 42.4994] },
];
// These are the two service road junctions with West 12 Mile Road, not
// the ends of the parking aisles. Transportation feature 86651320,
// secondary segments 4220295852 and 4220295782 in the tile cited above.
export const mosqueAccess = [
  {
    id: front,
    label: "West entrance",
    path: [
      [-83.4019804, 42.4980444],
      [-83.4019911, 42.4981709],
      [-83.4019858, 42.49825],
      [-83.4018999, 42.4984517],
      [-83.4018677, 42.4986891],
      [-83.4018946, 42.499401],
      [-83.4018892, 42.4994247],
    ],
  },
  {
    id: east,
    label: "East entrance",
    path: [
      [-83.4000224, 42.4980918],
      [-83.4000438, 42.4985744],
      [-83.4000707, 42.499136],
      [-83.400076, 42.4993061],
      [-83.400087, 42.4994782],
    ],
  },
];
export function drivingPoint(lot) {
  const key = lotKey(lot?.lotId ? { ...lot, id: lot.lotId } : lot);
  const gate = mosqueAccess.find((g) => g.id === key);
  if (!gate) return lotPoint(lot);
  const [lon, lat] = gate.path[0];
  return { lon, lat };
}
export const driveway = {
  from: front,
  to: east,
  path: [
    [-83.40027, 42.499473],
    [-83.39991, 42.499484],
  ],
  oneWay: false,
};
export const pairKey = ({ from, to }) => JSON.stringify([from, to].sort());
export const mosqueKey = pairKey(driveway);
export function lotKey(lot) {
  if (!lot?.id && lot?.id !== 0) return null;
  const id = osmIdOf(lot.id, lot.source) || String(lot.id);
  if ([front, east].includes(id)) return id;
  // A tile can renumber a lot. Match just the two interior anchors, not the
  // little loops on the other side of the service drives.
  if (lot.ring?.length >= 4) {
    const inside = mosqueLots.filter((l) => inRing(l.pos, lot.ring) && !lot.holes?.some((h) => inRing(l.pos, h)));
    if (inside.length === 1) return inside[0].id;
  }
  return id;
}
export function linkedLots(lots, extra) {
  const byId = new Map();
  for (const l of extra ? [extra, ...lots] : lots) {
    const id = lotKey(l);
    if (!id || !lotPoint(l)) continue;
    const prev = byId.get(id);
    if (!prev || (l.spaces?.length || 0) > (prev.spaces?.length || 0)) byId.set(id, l);
  }
  return byId;
}
export function effectiveLinks(changes = []) {
  const rows = new Map([[mosqueKey, driveway]]);
  for (const row of changes) {
    if (row.disabled) rows.delete(pairKey(row));
    else rows.set(pairKey(row), row);
  }
  return [...rows.values()];
}
export function mosqueAt(at, zoom, title = "") {
  if (!at || !Number.isFinite(at[0] + at[1])) return false;
  if (title && /muslim community mosque/i.test(title) && distM(at, mosque.centre) < 350) return true;
  if (zoom < 15) return false;
  if (mosqueAccess.some((g) => distM(at, g.path[0]) < 35)) return true;
  return (
    inRing(at, mosque.shape.ring) ||
    mosqueLots.some((l) => distM(at, l.pos) < 55) ||
    distM(at, [-83.40009, 42.499478]) < 30
  );
}

// Pick one directly connected pair. Retain the starting lot, even if its
// partner requires a different permit or the link goes the other way.
export function directionSite({ lot, selected, lots, links, permits = {}, centre, zoom, title }) {
  const key = lotKey(lot);
  const source = linkedLots(lots, lot);
  const explicit = selected?.demoFeedId === mosque.demoFeedId;
  const isSite = explicit || key === front || key === east || (!lot && !selected && mosqueAt(centre, zoom, title));
  const destination = selected || (isSite ? mosque : null);
  let origin = key;
  if (isSite && ![front, east].includes(origin)) {
    origin = centre && distM(centre, mosqueLots[1].pos) < 45 ? east : front;
  }
  if (!origin) return null;
  const get = (id) => source.get(id) || mosqueLots.find((l) => l.id === id);
  const first = get(origin);
  if (!first) return null;
  const choices = links
    .filter((l) => l.from === origin || (!l.oneWay && l.to === origin))
    .map((l) => ({ link: l, other: get(l.from === origin ? l.to : l.from) }))
    .filter(({ other }) => other && stillPermitted(other, permits));
  if (destination)
    choices.sort((a, b) => distToLot(destination.centre, a.other) - distToLot(destination.centre, b.other));
  const choice = choices[0];
  return { first, second: choice?.other, link: choice?.link, destination, origin };
}
export function linkError(a, b, path) {
  if (!a || !b || lotKey(a) === lotKey(b)) return "Pick two different lots.";
  if (path.length < 2) return "Mark the aisle in each lot.";
  if (path.length > 16) return "Use up to 16 points.";
  const near = (l, p) => distToLot(p, l) <= (l.ring?.length ? 10 : 60) && !l.holes?.some((h) => inRing(p, h));
  if (!near(a, path[0]) || !near(b, path.at(-1))) return "Start in the first lot and finish in the second.";
  const length = path.slice(1).reduce((s, p, i) => s + distM(path[i], p), 0);
  if (!(length >= 2 && length <= 400)) return "Choose a driveway between 2 and 400 metres.";
  return "";
}
