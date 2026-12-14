// The occupancy engine in the app: one engine per lot plan (feed), fed with
// the camera readings that reach the phone and with drivers' check-ins. It
// turns "free/taken as of the last reading" into beliefs that fade with time
// (a 10-minute-old "free" is less sure than a 5-second-old one), and answers
// "how likely is this space still free when I get there?".
// App times are milliseconds; the engine works in seconds.
import { createOccupancyEngine } from "./occupancyEngine.js";

const rowOf = (label = "") => String(label).replace(/\d+/g, "") || "lot";

export function createLiveFusion({ minArriveFree = 0.98 } = {}) {
  const lots = new Map(); // feedId -> { engine, key, readingAt, seen: Set of check-in keys }

  /**
   * spaces: [{ id, label }]; reading: { at, spaces: [[id, "o"|"f"|"u"]] } | null;
   * checkins: { spaceId: { at } } (other drivers' "I parked here").
   * Returns Map spaceId -> { state, p }.
   */
  function update(feedId, spaces, { reading = null, checkins = null, now = Date.now(), source = "camera-smoothed" } = {}) {
    const key = spaces.map((s) => s.id).join(",");
    let L = lots.get(feedId);
    if (!L || L.key !== key) {
      L = { engine: createOccupancyEngine({ spaces: spaces.map((s) => ({ id: s.id, x: 0, y: 0, zone: rowOf(s.label) })), prior: 0.5, startAt: now / 1000 }), key, readingAt: null, seen: new Set() };
      lots.set(feedId, L);
    }
    const e = L.engine;
    if (reading?.at && reading.at !== L.readingAt && Array.isArray(reading.spaces)) {
      L.readingAt = reading.at;
      const at = reading.at / 1000;
      for (const [id, s] of reading.spaces) if (s === "o" || s === "f") e.observe({ spaceId: id, occupied: s === "o", at, source }); // the camera page already smooths its readings
    }
    for (const [id, c] of Object.entries(checkins || {})) {
      const k = `${id}@${c.at}`;
      if (L.seen.has(k)) continue;
      L.seen.add(k);
      e.observe({ spaceId: id, occupied: true, at: (c.at || now) / 1000, source: "driver" });
    }
    const t = now / 1000;
    const out = new Map();
    for (const s of spaces) out.set(s.id, { state: e.stateOf(s.id, t), p: e.pNow(s.id, t) });
    return out;
  }

  /** P(the space is still free after etaSec), or 0 if it is not believed free. */
  function arriveChance(feedId, spaceId, etaSec, now = Date.now()) {
    const L = lots.get(feedId);
    if (!L) return 0;
    const e = L.engine, t = now / 1000;
    const st = e.stateOf(spaceId, t);
    if (st !== "verified-available" && st !== "likely-available") return 0;
    const raw = e.raw(spaceId);
    return (1 - e.pNow(spaceId, t)) * Math.exp(-e.rates(t, raw?.zone).lambda * etaSec);
  }
  const goodEnough = (feedId, spaceId, etaSec, now) => arriveChance(feedId, spaceId, etaSec, now) >= minArriveFree;

  return { update, arriveChance, goodEnough, engine: (feedId) => lots.get(feedId)?.engine || null, minArriveFree };
}
