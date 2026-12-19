// Choosing a space for a SmartPark driver, holding it, and rerouting.
//
// A candidate space is scored by driving time + walking time, and kept only if
// P(still free when the driver arrives) is high enough:
//   P_arrive = P(free now) * exp(-takeRate * eta)
// takeRate: how fast free spaces IN THAT ZONE are being taken by OTHER cars (non-app
// drivers; SmartPark drivers respect holds). A hold is a soft claim among
// SmartPark users only, never a physical reservation, and is shown that way.
// If no space reaches the bar, the driver gets honest zone guidance instead.

export const DEFAULTS = {
  minArriveFree: 0.98,
  walkWeight: 5, // one second of walking costs like 5 s of driving: closest to the door that passes the free-on-arrival bar
  driveSpeed: 4, // m/s inside a lot (with turns)
  walkSpeed: 1.3,
  verifyIfOlderSec: 90, // ask a PTZ look if the best candidate's last look is older
  holdExtraSec: 120,
  candidates: 6,
};

/**
 * engine: createOccupancyEngine(); spaces: [{ id, x, y, zone }];
 * opts: { now, by (driver id), from {x,y}, destination {x,y}, driveDist(space) -> m,
 *         walkDist(space) -> m, exclude: Set, appShare (share of drivers using SmartPark) }
 * Returns { kind: "space", space, pArrive, eta, needsVerify, candidates }
 *      or { kind: "zone", zone, expectedFree, text } or { kind: "none", text }.
 */
export function chooseSpace(engine, spaces, opts) {
  const o = { ...DEFAULTS, ...opts };
  const { now } = o;
  const driveDist = o.driveDist || ((s) => Math.abs(s.x - o.from.x) + Math.abs(s.y - o.from.y));
  const walkDist = o.walkDist || ((s) => Math.hypot(s.x - o.destination.x, s.y - o.destination.y));
  const share = 1 - (o.appShare || 0) * 0.5; // SmartPark drivers respect holds
  const zoneRate = new Map();
  const takeRate = (s) => {
    if (!zoneRate.has(s.zone)) zoneRate.set(s.zone, engine.rates(now, s.zone).lambda * share);
    return zoneRate.get(s.zone);
  };
  const list = [];
  for (const s of spaces) {
    if (o.exclude?.has(s.id)) continue;
    const st = engine.stateOf(s.id, now);
    if (st !== "verified-available" && st !== "likely-available" && !(st === "assigned" && engine.raw(s.id).hold?.by === o.by)) continue;
    if (engine.isHeldByOther(s.id, o.by, now)) continue;
    const eta = driveDist(s) / o.driveSpeed;
    const pFree = 1 - engine.pNow(s.id, now);
    const pArrive = pFree * Math.exp(-takeRate(s) * eta);
    const cost = eta + o.walkWeight * walkDist(s) / o.walkSpeed;
    list.push({ s, st, eta, pArrive, cost, age: now - engine.raw(s.id).obsAt });
  }
  list.sort((a, b) => a.cost - b.cost);
  const ok = list.filter((c) => c.pArrive >= o.minArriveFree);
  const best = ok[0];
  // Close candidates that would pass after a fresh look: ask for it.
  const verify = list.slice(0, o.candidates).filter((c) => c.age > o.verifyIfOlderSec && (!best || c.cost <= best.cost)).map((c) => c.s.id);
  if (best) {
    return { kind: "space", space: best.s, state: best.st, pArrive: best.pArrive, eta: best.eta, needsVerify: verify, candidates: ok.slice(0, o.candidates).map((c) => c.s.id) };
  }
  // Zone guidance: the zone with the most free spaces expected, near enough.
  const zones = engine.zoneSummary(now).filter((z) => z.expectedFree >= 1.5);
  if (!zones.length) return { kind: "none", needsVerify: verify, text: "No free space can be confirmed right now. The lot may be full." };
  const zcost = (z) => (Math.abs(z.x - o.from.x) + Math.abs(z.y - o.from.y)) / o.driveSpeed + o.walkWeight * Math.hypot(z.x - o.destination.x, z.y - o.destination.y) / o.walkSpeed - 20 * Math.min(5, z.expectedFree);
  const z = zones.sort((a, b) => zcost(a) - zcost(b))[0];
  return {
    kind: "zone", zone: z.zone, expectedFree: z.expectedFree, at: { x: z.x, y: z.y }, needsVerify: verify,
    text: `Head to zone ${z.zone}: about ${Math.round(z.expectedFree)} spaces there are probably free, but none is confirmed right now.`,
  };
}

/**
 * A trip from choice to parked. step(now) re-checks the target and returns
 * { kind: "ok" | "reroute" | "zone" | "none", ... }. The hold lasts eta + holdExtraSec.
 */
export function createTrip(engine, spaces, opts) {
  const o = { ...DEFAULTS, ...opts };
  const tried = new Set();
  let target = null, reroutes = 0;
  function pick(now) {
    const r = chooseSpace(engine, spaces, { ...o, now, exclude: tried });
    if (r.needsVerify?.length) engine.request(r.needsVerify, o.by, now + 120);
    if (r.kind === "space") {
      target = r;
      engine.hold(r.space.id, o.by, now + r.eta + o.holdExtraSec, now);
      engine.request([r.space.id], o.by, now + r.eta + o.holdExtraSec);
    } else target = null;
    return r;
  }
  function step(now) {
    if (!target) return pick(now);
    const p = engine.pNow(target.space.id, now);
    const st = engine.stateOf(target.space.id, now);
    const taken = Boolean(engine.raw(target.space.id).lock) || p > 0.5 || st === "likely-occupied" || st === "verified-occupied" || engine.isHeldByOther(target.space.id, o.by, now);
    if (!taken) return { kind: "ok", ...target };
    engine.release(target.space.id, o.by);
    tried.add(target.space.id);
    reroutes += 1;
    const r = pick(now);
    return { ...r, rerouted: true };
  }
  function done(now) { if (target) engine.release(target.space.id, o.by); target = null; return now; }
  return { start: pick, step, done, get target() { return target; }, get reroutes() { return reroutes; } };
}
