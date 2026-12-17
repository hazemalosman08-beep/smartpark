// Helpers for SmartPark World inside the app: closest parking to a building
// and live camera readings on World's lots. Pure (tested without a browser).
// All points are [longitude, latitude].

import { availability, READING_MAX_AGE_MS } from "../availability.js";
import { osmIdOf } from "./lotDrafts.js";

/** Metres between two [lon, lat] points (straight line). */
export function distM(a, b) {
  const r = Math.PI / 180, k = Math.cos(((a[1] + b[1]) / 2) * r);
  return Math.hypot((b[1] - a[1]) * 110540, (b[0] - a[0]) * 111320 * k);
}

/** Is [lon, lat] inside a ring of [lon, lat]? */
export function inRing(p, ring = []) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i], [xj, yj] = ring[j];
    if ((yi > p[1]) !== (yj > p[1]) && p[0] < ((xj - xi) * (p[1] - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const centre = (ring) => ring.reduce((a, q) => [a[0] + q[0] / ring.length, a[1] + q[1] / ring.length], [0, 0]);
/** Nearest point of a ring's edges to p (for lots: walking starts at the lot's edge). */
export function nearestOnRing(p, ring) {
  let best = null, bestD = Infinity;
  for (let i = 0; i + 1 < ring.length; i++) {
    const [a, b] = [ring[i], ring[i + 1]];
    const k = Math.cos((p[1] * Math.PI) / 180);
    const ax = a[0] * k, bx = b[0] * k, px = p[0] * k;
    const dx = bx - ax, dy = b[1] - a[1];
    const t = dx || dy ? Math.max(0, Math.min(1, ((px - ax) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy))) : 0;
    const q = [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
    const d = distM(p, q);
    if (d < bestD) { bestD = d; best = q; }
  }
  return { point: best, d: bestD };
}

/**
 * A building at a point from World's campus buildings ([name, ring] pairs),
 * the smallest one containing it: { name, ring, centre } or null.
 */
export function buildingAt(buildings = [], at) {
  let hit = null, area = Infinity;
  for (const [name, ring] of buildings) {
    if (!Array.isArray(ring) || ring.length < 4 || !inRing(at, ring)) continue;
    const xs = ring.map((q) => q[0]), ys = ring.map((q) => q[1]);
    const a = (Math.max(...xs) - Math.min(...xs)) * (Math.max(...ys) - Math.min(...ys));
    if (a < area) { area = a; hit = { name: name || "", ring, centre: centre(ring) }; }
  }
  return hit;
}

/**
 * Closest lots to a building (or point): straight-line metres from the
 * building's centre to the lot's nearest edge (to its pin when it has no
 * outline), nearest first. Lots the point is inside are left out, unless
 * `inside` (a building mapped inside a lot's outline: that lot, at 0 m, first).
 */
export function nearestLots(lots = [], at, n = 5, { inside = false } = {}) {
  const seen = new Set();
  return lots
    .filter((l) => l && (l.ring?.length >= 4 || Array.isArray(l.pos)) && !seen.has(l.id) && seen.add(l.id))
    .map((l) => ({ lot: l, d: l.ring?.length >= 4 ? (inRing(at, l.ring) ? 0 : nearestOnRing(at, l.ring).d) : distM(at, l.pos) }))
    .filter((x) => inside || x.d > 0) // inside: a building mapped inside a lot's outline (that lot surrounds it)
    .sort((a, b) => a.d - b.d)
    .slice(0, n);
}

/** Walking minutes for straight-line metres (1.3 m/s, paths 1.3x longer than a straight line), at least 1. */
const WALK_MS = 1.3, DETOUR = 1.3;
export const walkMin = (m) => Math.max(1, Math.round((m * DETOUR) / WALK_MS / 60));

/**
 * Camera lots of this app on World's lots: Map worldLotId -> { feed, free,
 * total, at, stale }. Only lots whose map id is the map lot a camera was
 * linked to; only feeds with a camera and a reading.
 */
export function liveOnWorld(worldLots = [], feeds = [], now = Date.now(), maxAge = READING_MAX_AGE_MS) {
  const out = new Map();
  for (const l of worldLots) {
    const id = osmIdOf(l.id, l.source);
    if (!id) continue;
    const linked = feeds.filter(x => (x.camera || x.cameraLot) && !x.demo && !x.test &&
      (x.lotId === id || (x.lotIds || []).map(String).includes(id)));
    const f = linked.sort((a, b) => (b.reading?.at || 0) - (a.reading?.at || 0))[0];
    if (f) out.set(l.id, { feed: f, ...availability(f, now, maxAge) });
  }
  return out;
}

/** Metres from a point to a lot: 0 inside it, else to its nearest edge (or its pin). Infinity if the lot has no place. */
export function distToLot(at, lot) {
  if (!at || !lot) return Infinity;
  if (lot.ring?.length >= 4) return inRing(at, lot.ring) ? 0 : nearestOnRing(at, lot.ring).d;
  return Array.isArray(lot.pos) ? distM(at, lot.pos) : Infinity;
}

/** Where directions to a lot point: its pin, else the middle of its outline. { lat, lon } or null. */
export function lotPoint(lot) {
  const p = Array.isArray(lot?.pos) ? lot.pos : lot?.ring?.length >= 4 ? centre(lot.ring.slice(0, -1)) : null;
  return p && Number.isFinite(p[0]) && Number.isFinite(p[1]) ? { lat: p[1], lon: p[0] } : null;
}

/**
 * Heights (m) World's 3D scene gives its campus buildings, in campus.json order
 * (null for those it does not draw). Mirrors the supplied build: buildings more
 * than 730 m east-west or 275 m north-south of the campus centre are left out;
 * T Wallace and the Library are 14 m; the rest 8, 10 or 12 m from a fixed
 * random sequence (seed 1321), one draw per drawn building.
 */
export const CAMPUS_CENTRE = [-83.37013, 42.49282];
export function campusBuildingHeights(buildings = [], centre = CAMPUS_CENTRE) {
  const merc = ([lon, lat]) => [(lon + 180) / 360, (1 - Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) / Math.PI) / 2];
  const o = merc(centre), unit = 1 / (40075016.68557849 * Math.cos((centre[1] * Math.PI) / 180));
  let r = 1321;
  const rand = () => (r = (Math.imul(1664525, r) + 1013904223) >>> 0) / 4294967296;
  return buildings.map(([name, ring]) => {
    if (!Array.isArray(ring) || ring.length < 4) return null;
    const m = merc(ring[0]);
    if (Math.abs((m[0] - o[0]) / unit) > 730 || Math.abs((m[1] - o[1]) / unit) > 275) return null;
    return /T Wallace|Library/.test(name || "") ? 14 : 8 + Math.floor(rand() * 3) * 2;
  });
}

/** A ring pushed out from its middle by `m` metres (to draw just outside a building's own walls). */
export function growRing(ring, m = 0.4) {
  const c = centre(ring.slice(0, -1));
  return ring.map((q) => {
    const d = distM(c, q);
    return d ? [c[0] + (q[0] - c[0]) * (1 + m / d), c[1] + (q[1] - c[1]) * (1 + m / d)] : q;
  });
}

/**
 * Search history (kept on this device): newest first, at most `max`. A search
 * for the same place again (same name, within 200 m) moves it to the top.
 * item: { label, sub?, center: [lon, lat], zoom?, at }
 */
export function addSearch(list = [], item, max = 12) {
  const label = String(item?.label || "").trim().slice(0, 120);
  const c = item?.center;
  if (!label || !Array.isArray(c) || !c.every(Number.isFinite)) return list;
  const same = (x) => x.label.toLowerCase() === label.toLowerCase() && distM(x.center, c) < 200;
  const clean = { label, sub: String(item.sub || "").slice(0, 120), center: [+c[0].toFixed(6), +c[1].toFixed(6)], zoom: Number.isFinite(item.zoom) ? item.zoom : 16, at: item.at || Date.now() };
  return [clean, ...list.filter((x) => x && !same(x))].slice(0, max);
}
