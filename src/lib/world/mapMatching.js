import { fromCampus, autoToPlacement } from "../feedPlacement.js";
import { dist, projectOnSegment } from "../vision/geometry.js";
import { closedLane, direction } from "../vision/traffic.js";
import { distToLot } from "./worldHost.js";

export function validFix(fix, maxError = 25, now = Date.now()) {
  const c = fix?.coords;
  return Number.isFinite(c?.longitude) && Number.isFinite(c?.latitude)
    && c.accuracy > 0 && c.accuracy <= maxError && now - fix.timestamp <= 10000 && now >= fix.timestamp - 1000;
}

// Work in a local plane in metres with y pointing south. Keep fixes on the
// phone. Only geometry already loaded in the map is used for road matching.
function localFrame(lon, lat) {
  const k = 111320 * Math.cos(lat * Math.PI / 180);
  return {
    xy: ([x,y]) => ({x:(x-lon)*k, y:(lat-y)*110540}),
    ll: p => [lon+p.x/k,lat-p.y/110540],
  };
}

export function approachFix(fix, map, lot, now = Date.now()) {
  if (!validFix(fix,25,now)) return null;
  const c = fix.coords, raw = [c.longitude,c.latitude];
  const edge = distToLot(raw,lot);
  if (!Number.isFinite(edge)) return null;
  let point = raw, onRoad = false;
  if (edge > 0 && edge < 1500 && map?.getSource("world")) {
    const frame = localFrame(...raw), origin = {x:0,y:0};
    let best = Math.min(14,c.accuracy + 2);
    try {
      for (const f of map.querySourceFeatures("world",{sourceLayer:"transportation"})) {
        const p = f.properties || {};
        if (!/^(motorway|trunk|primary|secondary|tertiary|minor|service|residential|unclassified|living_street)$/.test(p.class)
          || p.subclass === "parking_aisle" || p.brunnel || closedLane(p)) continue;
        const g = f.geometry;
        for (const line of g.type === "MultiLineString" ? g.coordinates : g.type === "LineString" ? [g.coordinates] : []) {
          for (let j = 1; j < line.length; ++j) {
            const a = frame.xy(line[j-1]), b = frame.xy(line[j]);
            const hit = projectOnSegment(origin,a,b);
            if (hit.distance >= best) continue;
            if (c.speed > 2 && Number.isFinite(c.heading)) {
              const bearing = Math.atan2(b.x-a.x,a.y-b.y);
              if (Math.abs(Math.cos(bearing - c.heading*Math.PI/180)) < 0.6) continue;
            }
            best = hit.distance;
            point = frame.ll(hit.point);
            onRoad = true;
          }
        }
      }
    } catch { /* map tiles are optional */ }
  }
  // A parallel street can run a few metres outside a parking lot.
  const inside = lot.ring?.length >= 4 ? edge === 0 || (!onRoad && edge <= Math.min(5,c.accuracy))
    : edge <= 60 && !onRoad;
  return {point, arrived:inside && !(c.speed > 8), timestamp:fix.timestamp, onRoad};
}

export function lotProjection(feed) {
  const g = feed.calibration?.geo, a = feed.auto;
  if (g && [g.lon0,g.lat0,g.turn,g.x0,g.y0].every(Number.isFinite)) {
    const frame = localFrame(g.lon0,g.lat0);
    const c = Math.cos(g.turn), s = Math.sin(g.turn);
    return ll => {
      const p = frame.xy(ll);
      return {x:p.x*c-p.y*s-g.x0, y:p.x*s+p.y*c-g.y0};
    };
  }
  if (a?.mpu > 0 && [a.lon,a.lat,a.angle,a.pcx,a.pcy].every(Number.isFinite)) {
    const frame = localFrame(a.lon,a.lat);
    const pl = autoToPlacement(a, {minlon:a.lon,maxlon:a.lon,minlat:a.lat,maxlat:a.lat}, feed.placement || {});
    return ll => fromCampus(frame.xy(ll),pl);
  }
  return null;
}

// Heading disambiguates intersections. Continuity keeps drifting fixes from
// oscillating between parallel aisles. Ambiguous first fixes stay unmatched.
export function matchAisle(lot, raw, { accuracy, heading, timestamp }, previous = null) {
  if (!raw || !Number.isFinite(raw.x+raw.y) || !(accuracy > 0 && accuracy <= 12)) return null;
  const unit = lot.metersPerUnit || 1;
  const elapsed = previous ? (timestamp-previous.timestamp)/1000 : Infinity;
  const recent = elapsed >= 0 && elapsed < 8;
  const choices = [];
  for (const [index,lane] of lot.lanes.entries()) {
    if (closedLane(lane)) continue;
    const id = lane.id ?? index;
    for (let j=1; j<lane.points.length; j++) {
      const a = lane.points[j-1], b = lane.points[j];
      if (dist(a,b) < 1e-6) continue;
      const hit = projectOnSegment(raw,a,b);
      const d = hit.distance*unit;
      if (d > Math.min(8,accuracy+1.5)) continue;
      const moved = recent ? dist(previous.point,hit.point)*unit : 0;
      if (moved > 4 + elapsed*10) continue;
      const angle = Math.atan2(b.y-a.y,b.x-a.x);
      const cosine = Number.isFinite(heading) ? Math.cos(angle-heading) : 1;
      const dir = direction(lane);
      const facing = dir < 0 || (!dir && cosine < 0) ? angle+Math.PI : angle;
      const score = d + 4*(1-Math.abs(cosine)) + (recent && previous.id !== id ? 1.8 : 0) + 0.12*moved;
      choices.push({id,point:hit.point,heading:facing,score,timestamp,wrongWay:Boolean(dir && Number.isFinite(heading) && cosine*dir < -0.65)});
    }
  }
  const [best,other] = choices.sort((a,b) => a.score-b.score);
  if (!best || best.wrongWay || (other && other.score-best.score < 0.8 && dist(best.point,other.point)*unit > 3)) return null;
  return best;
}

export function matchedFix(fix, project, lot, previous, now = Date.now()) {
  if (!project || !validFix(fix,12,now)) return null;
  const c = fix.coords, raw = project([c.longitude,c.latitude]);
  let heading;
  if (Number.isFinite(c.heading) && c.speed > 1.2) {
    const rad = c.heading * Math.PI/180;
    const next = project(localFrame(c.longitude,c.latitude).ll({x:Math.sin(rad),y:-Math.cos(rad)}));
    heading = Math.atan2(next.y-raw.y,next.x-raw.x);
  }
  return matchAisle(lot, raw, {accuracy:c.accuracy, heading, timestamp:fix.timestamp},previous);
}
