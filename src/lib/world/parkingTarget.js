import { autoToPlacement, toCampus } from "../feedPlacement.js";
import { buildLaneGraph, deriveLot, distancesFrom, nearestNode, routeToStall } from "../vision/lot.js";
import { distM, distToLot, lotPoint, nearestOnRing } from "./worldHost.js";

const coord = p => Number.isFinite(p?.[0]) && Number.isFinite(p?.[1]);
const atBuilding = (at, b) => b.shape?.ring?.length >= 4 ? nearestOnRing(at, b.shape.ring).d : distM(at, b.centre);

// Use the closest edges of the lot and the building, including long lots whose
// pin can be much farther away than their perimeter. A selected building wins.
export function parkingDestination(lot, selected, buildings = []) {
  if (coord(selected?.centre)) return selected;
  const p = lotPoint(lot);
  if (!p) return null;
  let best = null, distance = 1000;
  for (const b of buildings) {
    if (!coord(b?.centre) || distM([p.lon, p.lat], b.centre) > 2500) continue;
    const outline = b.shape?.ring;
    let d = distToLot(b.centre, lot);
    if (outline?.length >= 4) {
      d = Infinity;
      for (const pt of outline) d = Math.min(d, distToLot(pt, lot));
      for (const pt of lot.ring || [lot.pos]) d = Math.min(d, atBuilding(pt, b));
    }
    if (d < distance) { best = b; distance = d; }
  }
  return best ? { ...best, automatic: true } : null;
}

// Undo the rotation in planFromWorldLot, or use the saved placement of a
// camera plan. No attempt to guess the orientation of an unaligned camera.
function projector(feed) {
  const g = feed.calibration.geo;
  const a = feed.auto;
  if (g && [g.turn, g.lon0, g.lat0, g.x0, g.y0].every(Number.isFinite)) {
    const c = Math.cos(g.turn), s = Math.sin(g.turn);
    const scale = 111320 * Math.cos(g.lat0 * Math.PI / 180);
    return p => {
      const x = p.x + g.x0, y = p.y + g.y0;
      return [g.lon0 + (x*c + y*s)/scale, g.lat0 - (y*c - x*s)/110540];
    };
  }
  if (a && a.mpu > 0 && [a.lat,a.lon,a.pcx,a.pcy,a.angle].every(Number.isFinite)) {
    const placement = autoToPlacement(a, { minlon:a.lon, maxlon:a.lon, minlat:a.lat, maxlat:a.lat }, feed.placement || {});
    return p => {
      const m = toCampus(p, placement);
      return [a.lon + m.x / (111320 * Math.cos(a.lat * Math.PI / 180)), a.lat - m.y / 110540];
    };
  }
  return null;
}

// Rank every eligible bay, even on large lots. Straight-line distances are
// estimates to a footprint (or its pin), not pedestrian routes.
export function closestSpace(feed, destination, statuses, lot = deriveLot(feed.calibration), graph = buildLaneGraph(lot.lanes), accessible = false) {
  const project = projector(feed);
  const geo = project && coord(destination?.centre);
  let local = null, nearest = Infinity;
  if (!geo) {
    for (const b of lot.buildings || []) {
      if (destination && !destination.automatic && b.name?.toLowerCase() !== destination.name?.toLowerCase()) continue;
      for (const s of lot.stalls) {
        const d = Math.hypot(s.centroid.x-b.x, s.centroid.y-b.y);
        if (d < nearest) { local = b; nearest = d; }
      }
    }
  }
  if (!geo && !local) return null;
  const table = lot.lanes.some(l => !l.auto) && graph.nodes.length ? distancesFrom(graph, lot.entrance) : null;
  const candidates = [];
  for (const st of lot.stalls) {
    if (st.blocked || st.kind === "reserved" || (st.kind === "accessible") !== accessible || statuses.get(st.id)?.status !== "free") continue;
    if (table) {
      const aisle = { x: st.front.x + 0.35*(st.front.x-st.back.x), y: st.front.y + 0.35*(st.front.y-st.back.y) };
      if (!Number.isFinite(table[nearestNode(graph, aisle)])) continue;
    }
    const d = geo ? atBuilding(project(st.centroid), destination)
      : Math.hypot(st.centroid.x-local.x, st.centroid.y-local.y) * lot.metersPerUnit;
    if (Number.isFinite(d)) candidates.push({ st, d });
  }
  candidates.sort((a,b) => a.d - b.d);
  const result = candidates.find(({st}) => routeToStall(lot, graph, st).length > 2);
  return {
    targetId: result?.st.id || null, meters: result?.d ?? null,
    name: geo ? destination.name : local.name, automatic: geo ? destination.automatic : !destination || destination.automatic,
    destinationId: local?.id || null,
  };
}
