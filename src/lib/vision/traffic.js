import { dist, projectOnSegment } from "./geometry.js";

const yes = v => [true, 1, "1", "yes", "true"].includes(v);
const denied = v => /^(no|private|permit|permit_only|restricted|staff|employees|members|customers|delivery|emergency|residents|disabled|designated)$/i.test(v);
export const closedLane = lane => yes(lane.blocked) || yes(lane.restricted) || yes(lane.closed) || denied(lane.access);

export function direction(lane) {
  const flag = lane.oneWay ?? lane.oneway ?? lane.direction;
  if (["-1", -1, "reverse", "backward"].includes(flag)) return -1;
  return yes(flag) || flag === "forward" || flag === "oneway" ? 1 : 0;
}

export function eligibleSpace(s, accessible = false, charging = false) {
  if (!s || closedLane(s) || yes(s.reserved) || s.permitRequired || s.restriction || s.hold) return false;
  const kind = String(s.kind || "").toLowerCase();
  const adapted = kind === "accessible" || kind === "disabled" || yes(s.accessible) || yes(s.disabled);
  if (adapted !== accessible) return false;
  const charger = ["ev", "charging", "electric", "ev_charging"].includes(kind) || yes(s.ev) || yes(s.charging);
  if (charger !== charging) return false;
  if (charger && ["ev", "charging", "electric", "ev_charging"].includes(kind)) return true;
  return !kind || ["normal","standard","regular","general","ordinary","parking","car","accessible","disabled"].includes(kind);
}

// With posted traffic rules, never infer junctions between parallel lanes or
// bridge disconnected ends. Split at true intersections, even between vertices.
export function trafficGraph(lanes) {
  const nodes = [], edges = new Map(), links = [], segments = [];
  const keys = new Map();
  function node(p) {
    const key = Math.round(p.x*1e6) + "," + Math.round(p.y*1e6);
    if (!keys.has(key)) {
      keys.set(key, nodes.length);
      edges.set(nodes.length, []);
      nodes.push(p);
    }
    return keys.get(key);
  }
  for (const lane of lanes) {
    const dir = direction(lane);
    const pts = dir < 0 ? [...lane.points].reverse() : lane.points;
    for (let i = 1; i < pts.length; ++i) {
      const a = pts[i-1], b = pts[i];
      if (dist(a,b) < 1e-6) continue;
      segments.push({a, b, cuts:[0,1], closed:closedLane(lane), directed:dir !== 0});
    }
  }
  const cross = (x,y,u,v) => x*v-y*u;
  for (const [i,s] of segments.entries()) {
    if (s.closed) continue;
    const dx = s.b.x-s.a.x, dy = s.b.y-s.a.y;
    for (let j = i+1; j < segments.length; ++j) {
      const r = segments[j];
      if (r.closed) continue;
      const ex = r.b.x-r.a.x, ey = r.b.y-r.a.y;
      const det = cross(dx,dy,ex,ey);
      if (Math.abs(det) < 1e-9) continue;
      const x = r.a.x-s.a.x, y = r.a.y-s.a.y;
      const t = cross(x,y,ex,ey)/det, u = cross(x,y,dx,dy)/det;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
        s.cuts.push(t);
        r.cuts.push(u);
      }
    }
    const at = t => node({x:s.a.x+t*dx,y:s.a.y+t*dy});
    let a = at(0);
    for (const t of s.cuts.sort((x,y) => x-y)) {
      const b = at(t);
      if (a === b) continue;
      const length = dist(nodes[a], nodes[b]);
      edges.get(a).push([b, length]);
      if (!s.directed) edges.get(b).push([a, length]);
      links.push({a,b,length,directed:s.directed});
      a = b;
    }
  }
  return {nodes, edges, links, closed:segments.filter(s => s.closed), controlled:true};
}

function connection(graph, p, limit) {
  let best;
  for (const link of graph.links) {
    const hit = projectOnSegment(p,graph.nodes[link.a],graph.nodes[link.b]);
    if (!best || hit.distance < best.distance) best = {...hit,link};
  }
  if (!best || best.distance > limit) return null;
  if (graph.closed.some(s => projectOnSegment(p,s.a,s.b).distance + 1e-6 < best.distance)) return null;
  return best;
}

// Virtual nodes let a car start and finish partway along a one-way segment.
// Only attach in the legal direction, so even a short reverse trip needs a loop.
export function attachTrip(graph, from, to, limit = Infinity) {
  const a = connection(graph,from,limit), b = connection(graph,to,limit);
  if (!a || !b) return null;
  const nodes = [...graph.nodes,a.point,b.point], edges = new Map(graph.edges);
  const start = nodes.length-2, goal = start+1;
  const add = (u,v) => edges.set(u,[...(edges.get(u) || []),[v,dist(nodes[u],nodes[v])]]);
  add(start,a.link.b);
  if (!a.link.directed || a.t < 1e-7) add(start,a.link.a);
  add(b.link.a,goal);
  if (!b.link.directed || b.t > 1-1e-7) add(b.link.b,goal);
  if (a.link === b.link && (!a.link.directed || a.t <= b.t)) add(start,goal);
  return {nodes,edges,start,goal};
}
