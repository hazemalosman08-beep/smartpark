// The Muslim Community Mosque lot (built into the app) in the hybrid
// simulator's lot format, so configurations can be compared on the lot the
// fixed-camera study used. Metres. Needs the app's lot model (node or browser).
import { builtInLots } from "../../builtInLots.js";
import { deriveLot, normalizeCalibration } from "../../vision/lot.js";

export function mosqueLot() {
  const feed = builtInLots()[0];
  const lot = deriveLot(normalizeCalibration(feed.calibration));
  const mpu = feed.auto.mpu;
  const spaces = lot.stalls.map((s) => {
    const p = s.poly.map((q) => ({ x: q.x * mpu, y: q.y * mpu }));
    const c = { x: p.reduce((a, q) => a + q.x, 0) / 4, y: p.reduce((a, q) => a + q.y, 0) / 4 };
    const e1 = Math.hypot(p[1].x - p[0].x, p[1].y - p[0].y), e2 = Math.hypot(p[2].x - p[1].x, p[2].y - p[1].y);
    const along = e1 > e2 ? [p[0], p[1]] : [p[1], p[2]];
    const row = s.label.replace(/\d+/g, "");
    return { id: s.id, label: s.label, x: c.x, y: c.y, angle: Math.atan2(along[1].y - along[0].y, along[1].x - along[0].x), zone: row, row };
  });
  const zones = [];
  for (const s of spaces) { let z = zones.find((x) => x.id === s.zone); if (!z) zones.push((z = { id: s.zone, spaces: [] })); z.spaces.push(s); }
  for (const z of zones) { z.x = z.spaces.reduce((a, s) => a + s.x, 0) / z.spaces.length; z.y = z.spaces.reduce((a, s) => a + s.y, 0) / z.spaces.length; }
  const pt = (q) => ({ x: q.x * mpu, y: q.y * mpu });
  const gates = (lot.entrances?.length ? lot.entrances : [lot.entrance]).filter(Boolean).map((e, i) => ({ id: `G${i + 1}`, ...pt(e) }));
  const dests = (lot.buildings || []).slice(0, 3).map((b) => ({ id: b.name || b.id, ...pt(b) }));
  const xs = spaces.map((s) => s.x), ys = spaces.map((s) => s.y);
  const W = Math.max(...xs) + 10, H = Math.max(...ys) + 10;
  return { n: spaces.length, spaces, zones, poles: [], roofs: dests.slice(0, 1).map((d) => ({ x: d.x, y: d.y, h: 12, kind: "roof" })), gates, dests, W, H, name: "Mosque lot (281 spaces)" };
}
