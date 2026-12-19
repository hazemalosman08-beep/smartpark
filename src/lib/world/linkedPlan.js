// Test directions only. Preserve each map's own row angle. Project their
// vertices into one metric frame, then join only the designated aisles.
import { builtInLots } from "../builtInLots.js";
import { deriveLot } from "../vision/lot.js";
import { projectOnSegment, pointInPolygon, dist } from "../vision/geometry.js";
import { front, east, lotKey, mosqueAccess, pairKey, mosqueKey } from "./lotLinks.js";
import { projector } from "./parkingTarget.js";
import { planFromWorldLot } from "./testPlan.js";

// Use the existing hand-built rows only on a side without a mapped layout.
// Align its aisle ends to the service roads (same tile as lotLinks.js).
function sketch(side) {
  const d = deriveLot(builtInLots()[0].calibration);
  const west = side === front;
  const left = west ? 4.64 : 74.9,
    right = west ? 74.9 : 125.9;
  const ll = (p) => {
    const t = (p.x - left) / (right - left);
    const lon = west ? -83.40184 + 0.001695 * t : -83.400028 + 0.001064 * t;
    return [lon, 42.499479 + (lon + 83.40009) * 0.0297 - (p.y - 53.3) * 0.0000156];
  };
  const rows = d.stalls.filter((s) => s.row <= "C" === west);
  const ys = west ? [42.6, 53.3] : [42.6, 53.3, 64.1, 74.9];
  const pt = (x, y) => ({ x, y });
  const lines = [
    ...ys.map((y) => [pt(left, y), pt(right, y)]),
    ...[left, right].map((x) => [pt(x, ys[0]), pt(x, ys.at(-1))]),
  ];
  return { stalls: rows, lanes: lines.map((points) => ({ points })), entrance: pt(west ? left : right, 53.3), ll };
}
function section(lot) {
  const key = lotKey(lot);
  if (!lot.spaces?.length && [front, east].includes(key)) return sketch(key);
  const calibration = planFromWorldLot(lot);
  if (!calibration) return null;
  const d = deriveLot(calibration);
  // The ordinary pavement router can use the outside of a back-to-back row.
  // In the joined graph include that aisle explicitly for outward-facing bays.
  const parallel = d.lanes.filter((l) => /^lane-\d+$/.test(l.id));
  for (const sign of [-1, 1]) {
    const base = sign < 0 ? parallel[0] : parallel.at(-1);
    if (
      !base ||
      !d.stalls.some((s) => sign * (s.front.y - s.back.y) > 2 && sign * (s.front.y - base.points[0].y) > 5)
    )
      continue;
    const y = sign * (Math.max(...d.stalls.flatMap((s) => s.poly.map((p) => sign * p.y))) + 3.5);
    const [a, b] = base.points;
    const points = [a, { x: a.x, y }, { x: b.x, y }, b];
    if (!crossesSpace(points, d.stalls)) d.lanes.push({ points });
  }
  // A faint back-to-back row can be inferred backwards. Try the opposite
  // opening only if the original approach missed the graph and there is
  // clear pavement to the same section's aisle. No change to stored spaces.
  const approaches = [];
  for (const s of d.stalls) {
    const approach = (a, b) => ({ x: a.x + 0.35 * (a.x - b.x), y: a.y + 0.35 * (a.y - b.y) });
    const entry = approach(s.front, s.back);
    const hit = nearest(d.lanes, entry);
    if (!hit || hit.distance <= 6) continue;
    const reverse = approach(s.back, s.front),
      other = nearest(d.lanes, reverse);
    if (other?.distance <= 6 && !crossesSpace([other.point, reverse], d.stalls)) {
      s.poly = [...s.poly.slice(2), ...s.poly.slice(0, 2)];
    } else if (hit.distance < 8 && !crossesSpace([hit.point, entry], d.stalls)) {
      // Extend a short, unobstructed turn-in off a wide aisle. Do not
      // increase the graph's snap distance for other vehicles or bays.
      const dx = s.front.x - s.back.x,
        dy = s.front.y - s.back.y;
      const dot = (hit.point.x - entry.x) * dx + (hit.point.y - entry.y) * dy;
      if (dot > 0.9 * hit.distance * Math.hypot(dx, dy))
        approaches.push({ points: [snap(d.lanes, entry), entry], turnIn: true });
    }
  }
  d.lanes.push(...approaches);
  return { ...d, ll: projector({ calibration }) };
}
function nearest(lanes, point) {
  let best = null;
  for (const lane of lanes)
    for (let i = 1; i < lane.points.length; i++) {
      const hit = projectOnSegment(point, lane.points[i - 1], lane.points[i]);
      if (!best || hit.distance < best.distance) best = { ...hit, lane, i };
    }
  return best;
}
function snap(lanes, point) {
  const best = nearest(
    lanes.filter((l) => !l.turnIn),
    point,
  );
  if (!best || best.distance > 15) return null;
  // Split even collinear segments at the point of attachment.
  const { lane, i, point: q, t } = best;
  if (t < 1e-6) return lane.points[i - 1];
  if (t > 1 - 1e-6) return lane.points[i];
  lane.points.splice(i, 0, q);
  return q;
}
function crossesSpace(path, stalls) {
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1],
      b = path[i],
      n = Math.ceil(dist(a, b) * 2);
    for (let k = 0; k <= n; k++) {
      const t = k / Math.max(n, 1),
        p = { x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) };
      if (stalls.some((s) => pointInPolygon(p, s.poly))) return true;
    }
  }
  return false;
}
export function linkedPlan({ first, second, link }) {
  const lots = second ? [first, second] : [first];
  const sections = lots.map(section);
  if (sections.some((s) => !s)) return null;
  const [lon0, lat0] = sections[0].ll(sections[0].entrance);
  const scale = 111320 * Math.cos((lat0 * Math.PI) / 180);
  const xy = ([x, y]) => ({ x: (x - lon0) * scale, y: (lat0 - y) * 110540 });
  const stalls = [],
    lanes = [];
  const parts = sections.map(({ ll, stalls: rows, lanes: lines, entrance }, i) => {
    const local = (p) => xy(ll(p)),
      key = lotKey(lots[i]);
    const prefix = lots.length === 1 ? "" : key === front ? "F-" : key === east ? "E-" : i + 1 + "-";
    for (const st of rows) {
      const { cameraPoly, front: mouth, back, centroid, heading, ...rest } = st; // eslint-disable-line no-unused-vars
      stalls.push({
        ...rest,
        id: prefix + st.id,
        row: prefix + st.row,
        label: prefix + st.label,
        section: key,
        poly: st.poly.map(local),
      });
    }
    const paths = lines.map((l, k) => ({ ...l, id: prefix + "lane" + k, auto: false, points: l.points.map(local) }));
    lanes.push(...paths);
    return { paths, entrance: local(entrance) };
  });
  if (second) {
    if (!link || (link.oneWay && link.from !== lotKey(first))) return null;
    const points = link.path.map(xy);
    if (link.to === lotKey(first)) points.reverse();
    const a = snap(parts[0].paths, points[0]),
      b = snap(parts[1].paths, points.at(-1));
    if (!a || !b) return null;
    const path = [a, ...points.slice(1, -1), b];
    if (crossesSpace(path, stalls)) return null;
    lanes.push({ id: "driveway", connector: true, oneWay: !!link.oneWay, points: path });
  }
  const gates = [];
  for (const [index, lot] of lots.entries()) {
    const access = mosqueAccess.find((g) => g.id === lotKey(lot));
    if (!access) continue;
    const drive = access.path.map(xy);
    // The eastern road meets the shared driveway, between the two sections.
    const crossing = second && pairKey(link) === mosqueKey && access.id === east && !link.oneWay;
    const lane = lanes.find((l) => l.id === "driveway");
    const end = snap(crossing ? [lane] : parts[index].paths, drive.at(-1));
    if (!end) return null;
    if (dist(end, drive.at(-1)) < 0.1) drive.pop();
    drive.push(end);
    lanes.push({ id: access.label, connector: true, points: drive });
    gates.push({ label: access.label, at: drive[0] });
  }
  const all = [...stalls.flatMap((s) => s.poly), ...lanes.flatMap((l) => l.points), parts[0].entrance];
  const xs = all.map((p) => p.x),
    ys = all.map((p) => p.y);
  const x0 = Math.min(...xs) - 6,
    y0 = Math.min(...ys) - 6,
    W = Math.max(...xs) - x0 + 6,
    H = Math.max(...ys) - y0 + 6;
  if (W > 1500 || H > 1500 || !Number.isFinite(W + H)) return null;
  const pc = (p) => ({ x: ((p.x - x0) * 100) / W, y: ((p.y - y0) * 100) / H });
  return {
    view: "overhead",
    aspect: W / H,
    ground: {
      quad: [
        { x: 0, y: 0 },
        { x: 100, y: 0 },
        { x: 100, y: 100 },
        { x: 0, y: 100 },
      ],
      width: W,
      length: H,
    },
    stalls: stalls.map((s) => ({ ...s, poly: s.poly.map(pc) })),
    lanes: lanes.map((l) => ({ ...l, points: l.points.map(pc) })),
    entrance: pc(gates[0]?.at || parts[0].entrance),
    entrances: gates.map((g) => pc(g.at)),
    gateNames: gates.map((g) => g.label),
    frontage: gates.length === 2 ? "West 12 Mile Road" : null,
    test: true,
    linked: !!second,
    geo: { lon0, lat0, turn: 0, x0, y0, W, H },
  };
}
