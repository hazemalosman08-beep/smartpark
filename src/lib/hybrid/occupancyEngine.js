import { updateLock } from "./spaceLock.js";

// The occupancy engine: one belief per parking space, fed by every source
// (fixed cameras, PTZ cameras, entrance/exit tags, phones), and one record per
// tagged vehicle (tags.js).
//
// Each space holds p = P(occupied) at time `at`. Between observations p drifts
// toward the lot's long-run fill: a space is a two-state Markov chain with
//   lambda: P/s that a free space gets taken   (from arrivals and free spaces)
//   mu:     P/s that a taken space is vacated  (1 / mean stay)
//   p(t) = pInf + (p0 - pInf) exp(-(lambda + mu) t),   pInf = lambda / (lambda + mu)
// so old information fades on its own instead of being trusted forever.
// Observations update p with Bayes' rule using each source's reliability.
//
// States (what a driver may be told):
//   verified-available / verified-occupied: seen directly (camera; for occupied
//       also a driver's own confirmation) within `verifyWindow`, and p past
//       the verified thresholds;
//   likely-available / likely-occupied: p past the likely thresholds and some
//       direct observation within `knowWindow`;
//   assigned: held for a SmartPark driver (not a physical reservation);
//   unknown: everything else. A space never seen is never "available".
// All times are seconds.

export const STATES = ["verified-available", "likely-available", "assigned", "unknown", "likely-occupied", "verified-occupied"];

// P(source says "occupied" | occupied), P(source says "free" | free).
export const DEFAULT_SOURCES = {
  fixed: { sens: 0.98, spec: 0.98, direct: true },
  ptz: { sens: 0.98, spec: 0.98, direct: true },
  // the app's camera page: a reading already smoothed over many frames (an assumption, not measured)
  "camera-smoothed": { sens: 0.995, spec: 0.995, direct: true },
  driver: { sens: 0.97, spec: 0.9, direct: true }, // a driver's "I parked here"
};
// "The car known to be in this space left": P(it really was that car).
export const LEFT_SOURCES = { "gate-exit": 0.9, "phone-left": 0.85 };

const logit = (p) => Math.log(p / (1 - p));
const sigmoid = (x) => 1 / (1 + Math.exp(-x));
const DIRECT_PRIOR_CAP = 2.2; // logit of 0.9
const clampP = (p) => Math.min(0.9995, Math.max(0.0005, p));

export function createOccupancyEngine({
  spaces,
  prior = 0.5, // before anything is known
  meanStaySec = 2 * 3600,
  sources = DEFAULT_SOURCES,
  verifyWindow = 180,
  knowWindow = 2400,
  verified = { free: 0.03, occupied: 0.97 },
  likely = { free: 0.2, occupied: 0.8 },
  tags = null, // createTagRegistry(), optional
  startAt = 0, // when the prior holds (seconds; the app passes "now")
} = {}) {
  const S = new Map();
  for (const s of spaces) {
    S.set(s.id, {
      id: s.id, x: s.x, y: s.y, zone: s.zone ?? null, lat: s.lat ?? null, lon: s.lon ?? null,
      p: prior, at: startAt, obsAt: -Infinity, source: null, conf: 0, tagId: null,
      lock: null, hold: null, observedOcc: null, lastFlipAt: -Infinity,
    });
  }
  const total = S.size;
  // Rates. Arrivals come from gate entries when there are gates, else from
  // flips the cameras saw; either way smoothed (EWMA, ~10 min).
  let arrivalsPerSec = 0, gateSeen = false, lastRateAt = 0;
  let flipsTaken = 0, freeExposure = 0; // camera-seen free->taken flips over free-space-seconds
  let mu = 1 / meanStaySec;
  let inside = null; // cars inside from gate counts (null: unknown)
  const verify = new Map(); // spaceId -> { reason, weight, at }
  const requested = new Map(); // spaceId -> { by, until }
  const events = []; // reconciliation, conflicts, moves (newest last; capped)
  const log = (e) => { events.push(e); if (events.length > 500) events.shift(); };

  const freeCountEstimate = () => { let f = 0; for (const s of S.values()) f += 1 - s.p; return Math.max(1, f); };
  // lambda needs a pass over all spaces: once per clock tick, not per space
  let lamAt = NaN, lamVal = 0, lamDirty = true;
  function lambda(now = NaN) {
    if (now === lamAt && !lamDirty) return lamVal;
    lamAt = now; lamDirty = false;
    lamVal = lambdaRaw();
    return lamVal;
  }
  // Gates give the arrival rate; free spaces are estimated, and Σ(1-p) counts
  // uncertain spaces as part-free, so with enough camera data the camera's
  // own (direct) rate is used when it is higher: the cautious choice.
  function lambdaRaw() {
    if (!gateSeen) return camLambda();
    const g = arrivalsPerSec / freeCountEstimate();
    return freeExposure > 3600 ? Math.max(g, camLambda()) : g;
  }
  const camLambda = () => (flipsTaken + 0.5) / (freeExposure + 0.5 * meanStaySec * 4);
  // Free spaces near entrances and buildings go first: each zone's take rate
  // relative to the lot's, from the flips cameras saw there (shrunk toward 1
  // while there is little data).
  const Z = new Map(); // zone -> { flips, exposure }
  function zoneFactor(zone) {
    const z = Z.get(zone);
    if (!z) return 1;
    const lc = camLambda();
    const f = ((z.flips + 2) / (z.exposure + 2 / lc)) / lc;
    return Math.min(5, Math.max(0.2, f));
  }
  /** p of one space now (decayed from its last update). */
  function pNow(s, now) {
    const dt = Math.max(0, now - s.at);
    if (!dt) return s.p;
    const l = lambda(now) * zoneFactor(s.zone), k = l + mu, pInf = k ? l / k : s.p;
    return pInf + (s.p - pInf) * Math.exp(-k * dt);
  }
  function settle(s, now) { s.p = clampP(pNow(s, now)); s.at = now; }

  function stateOf(s, now) {
    const p = pNow(s, now);
    if (s.lock) {
      if (s.lock.checking || s.lock.emptyAt != null) return "unknown";
      return now-s.obsAt<=verifyWindow && p>=verified.occupied ? "verified-occupied" : "likely-occupied";
    }
    if (s.hold && s.hold.until > now) return "assigned";
    const age = now - s.obsAt;
    if (age <= verifyWindow && s.directSource) {
      if (p <= verified.free && s.source !== "driver") return "verified-available";
      if (p >= verified.occupied) return "verified-occupied";
    }
    if (age <= knowWindow) {
      if (p <= likely.free) return "likely-available";
      if (p >= likely.occupied) return "likely-occupied";
    } else if (p >= likely.occupied) return "likely-occupied"; // taken is the safe side
    return "unknown";
  }

  function requestVerify(id, reason, weight, now) {
    const v = verify.get(id);
    if (!v || v.weight < weight) verify.set(id, { reason, weight, at: now });
  }

  /**
   * A direct or indirect reading of one space.
   * obs: { spaceId, occupied, at, source, conf = 1 }
   */
  function observe({ spaceId, occupied, at, source, conf = 1, visible = true }) {
    const s = S.get(spaceId);
    if (!s) return null;
    if (!Number.isFinite(at) || (at < s.at && s.obsAt !== -Infinity)) return null;
    const rel = sources[source] || sources.ptz;
    const visual = ["ptz","fixed","camera-smoothed"].includes(source);
    if (visual) {
      if (at <= s.obsAt || at*1000 <= s.lock?.at) return null;
      if (visible !== true || typeof occupied !== "boolean" || !Number.isFinite(conf) || conf < 0 || conf > 1) {
        s.lock = updateLock(s.lock, "unseen", at * 1000);
        return null;
      }
      const event = conf < 0.8 ? "unseen" : occupied ? "taken" : "clear";
      s.lock = updateLock(s.lock,event,at*1000);
    }
    if (typeof occupied !== "boolean" || !Number.isFinite(conf)) return null;
    settle(s, at);
    const before = s.p;
    // conf < 1 pulls the reading toward "no information"
    const sens = 0.5 + (rel.sens - 0.5) * conf, spec = 0.5 + (rel.spec - 0.5) * conf;
    const lr = occupied ? sens / (1 - spec) : (1 - sens) / spec;
    // Looks are not independent (the same camera, the same shadow), so a
    // direct look starts from a belief capped at 10%..90%: one clear look
    // can overturn an old certainty, and repeating it doesn't pile up.
    const cap = rel.direct ? DIRECT_PRIOR_CAP : 6;
    const prior = Math.max(-cap, Math.min(cap, logit(s.p)));
    s.p = clampP(sigmoid(prior + Math.log(lr)));
    // Conflict: a confident belief from a recent direct look is contradicted.
    const said = occupied;
    const recent = at - s.obsAt < verifyWindow * 2;
    const conflicted = recent && ((before > 0.9 && !occupied) || (before < 0.1 && occupied));
    if (conflicted) {
      log({ type: "conflict", at, spaceId, source, before: +before.toFixed(3), said: occupied ? "occupied" : "free" });
      requestVerify(spaceId, "conflict", 8, at);
    }
    if (rel.direct) {
      // Turnover statistics count a change only when two looks in a row agree
      // (one misread must not look like a car arriving and leaving).
      if (s.observedOcc !== null && s.obsAt > -Infinity) {
        const dt = at - s.obsAt;
        if (s.observedOcc === false) {
          freeExposure += dt;
          let z = Z.get(s.zone); if (!z) Z.set(s.zone, (z = { flips: 0, exposure: 0 }));
          z.exposure += dt;
        }
        if (occupied !== s.observedOcc) {
          if (s.pendingOcc === occupied) {
            if (occupied) { flipsTaken += 1; const z = Z.get(s.zone); if (z) z.flips += 1; }
            s.lastFlipAt = at;
            s.pendingOcc = null;
          } else { s.pendingOcc = occupied; occupied = s.observedOcc; } // keep the confirmed state for now
        } else s.pendingOcc = null;
      }
      s.observedOcc = occupied;
      s.obsAt = at; s.source = source; s.directSource = true; s.conf = conf;
      if (s.lock?.checking || s.lock?.emptyAt != null) requestVerify(spaceId,"check vacancy",10,at);
      else if (!conflicted && (source !== "driver" || said)) verify.delete(spaceId);
    } else {
      requestVerify(spaceId, source, 3, at);
    }
    // keep the camera-flip estimate a moving window
    if (freeExposure > 6 * 3600 * Math.max(1, total / 10)) {
      flipsTaken *= 0.5; freeExposure *= 0.5;
      for (const z of Z.values()) { z.flips *= 0.5; z.exposure *= 0.5; }
    }
    return s;
  }

  /**
   * The car believed to be in a space left (sure exit match, phone drove
   * away). If that is right (prob conf) the space is free; if not, nothing
   * changed: p <- p * (1 - conf). Not a direct look: a PTZ look is asked for.
   */
  function observeLeft({ spaceId, at, source, conf = LEFT_SOURCES[source] ?? 0.8 }) {
    const s = S.get(spaceId);
    if (!s || at < s.at) return null;
    settle(s, at);
    s.p = clampP(s.p * (1 - conf));
    s.lock = updateLock(s.lock, source === "gate-exit" ? "exit" : "unseen", at * 1000);
    requestVerify(spaceId, source, 10, at);
    return s;
  }

  /**
   * Soft evidence: a car (a phone's estimate) parked in ONE of these spaces.
   * candidates: [{ spaceId, prob }] summing to <= 1. Each space i becomes
   * p_i + (1 - p_i) q_i: it is taken if it already was, or if this car took it.
   */
  function observeSomewhere({ candidates, at, source = "phone" }) {
    let mass = 0;
    for (const c of candidates) {
      const s = S.get(c.spaceId);
      if (!s) continue;
      settle(s, at);
      const q = Math.min(1, Math.max(0, c.prob));
      s.p = clampP(s.p + (1 - s.p) * q);
      mass += q;
      if (q > 0.15) requestVerify(c.spaceId, source, 4 * q, at);
    }
    return mass;
  }

  // ---- gates ----
  function noteRate(at, n = 1) {
    lamDirty = true;
    const dt = Math.max(1, at - lastRateAt);
    const a = 1 - Math.exp(-dt / 600);
    arrivalsPerSec = arrivalsPerSec * (1 - a) + (n / dt) * a;
    lastRateAt = at;
  }
  function gateEntry({ at, fingerprint = null, gateId = null }) {
    gateSeen = true;
    noteRate(at, 1);
    if (inside !== null) inside += 1;
    return tags ? tags.enter({ at, fingerprint, gateId }) : null;
  }
  function gateExit({ at, fingerprint = null }) {
    if (inside !== null) inside = Math.max(0, inside - 1);
    noteRate(at, 0);
    if (!tags) return { sure: false };
    const r = tags.exit({ at, fingerprint });
    if (r.sure && r.tag.confirmedSpace && S.get(r.tag.confirmedSpace)?.tagId === r.tag.id) {
      const s = S.get(r.tag.confirmedSpace);
      if (s && s.tagId === r.tag.id) s.tagId = null;
      observeLeft({ spaceId: r.tag.confirmedSpace, at, source: "gate-exit", conf: 0.9 * Math.min(1, r.score / 0.8) });
      log({ type: "exit-recheck", at, spaceId: r.tag.confirmedSpace, score: +r.score.toFixed(2) });
    } else if (!r.sure) {
      for (const c of r.candidates) {
        const t = tags.get(c.id);
        if (t?.confirmedSpace) requestVerify(t.confirmedSpace, "unsure-exit", 5, at);
      }
      log({ type: "exit-unmatched", at, candidates: r.candidates.length });
    }
    return r;
  }
  function setInside(n) { inside = n; }

  /** Would a fingerprint of the car in this space be used now? (Lets callers skip computing it.) */
  function needsFingerprint(spaceId, at) {
    const s = S.get(spaceId);
    if (!s || !tags) return false;
    if (s.tagId && tags.get(s.tagId)) return s.linkTriedAt == null || at - s.linkTriedAt >= 300;
    return s.linkTriedAt == null || at - s.linkTriedAt >= 300 || s.observedOcc === false;
  }
  const s0FreeAt = (id) => { const s = S.get(id); return s && s.observedOcc === false ? s.obsAt : null; };
  /** A PTZ / fixed camera reading of a space, with the car's fingerprint if seen. */
  function cameraReading({ spaceId, occupied, at, source = "ptz", conf = 1, fingerprint = null, visible = true }) {
    const wasFreeAt = s0FreeAt(spaceId);
    const s = observe({ spaceId, occupied, at, source, conf, visible });
    if (!s || !tags) return s;
    if (occupied) {
      // Linking a car to its tag costs a search over all tags: once per car,
      // then again only every 5 min if it failed (the tag may not exist).
      if (s.tagId && !tags.get(s.tagId)) s.tagId = null; // that tag left
      if (!s.tagId && s.linkTriedAt != null && at - s.linkTriedAt < 300) return s;
      if (s.tagId && (!fingerprint || (s.linkTriedAt != null && at - s.linkTriedAt < 300))) return s; // re-check the same car every 5 min
      s.linkTriedAt = at;
      const r = tags.observeParked({ at, spaceId, fingerprint, position: { x: s.x, y: s.y }, freshSince: wasFreeAt });
      if (r.tag) s.tagId = r.tag.id;
      if (r.moved) {
        const old = S.get(r.moved);
        if (old && old.tagId === r.tag.id) { old.tagId = null; settle(old, at); old.p = clampP(old.p * 0.3); requestVerify(r.moved, "moved", 6, at); }
        log({ type: "space-change", at, tag: r.tag.id, from: r.moved, to: spaceId });
      }
    } else if (s.tagId || s.linkTriedAt != null) {
      s.linkTriedAt = null;
      if (s.lock || !s.tagId || s.p > 0.3) return s; // one odd "free" reading doesn't unlink the car
      const t = tags.get(s.tagId);
      if (t && t.confirmedSpace === spaceId) tags.unlocate(t.id);
      s.tagId = null;
    }
    return s;
  }

  // ---- active tracking (vehicleTracker.js) ----
  /**
   * A tracked car was followed into `spaceId` and seen parked there, and the
   * confirming look agreed with its tag (conf: how sure the identity is).
   * The space is marked taken and the tag tied to it; a car another tag said
   * was here is no longer placed (it is looked for again).
   */
  function trackedPark({ tagId, spaceId, at, conf = 0.95, fingerprint = null }) {
    const s = observe({ spaceId, occupied: true, at, source: "ptz", conf: 1 });
    if (!s || !tags) return s;
    const t = tags.get(tagId);
    if (!t) return s;
    const other = tags.bySpace(spaceId);
    if (other && other.id !== tagId) tags.unlocate(other.id);
    const from = t.confirmedSpace;
    if (from && from !== spaceId) {
      const old = S.get(from);
      if (old && old.tagId === tagId) { old.tagId = null; settle(old, at); old.p = clampP(old.p * 0.3); requestVerify(from, "moved", 6, at); }
      log({ type: "space-change", at, tag: tagId, from, to: spaceId });
    }
    tags.confirm(tagId, spaceId, at);
    t.idConfidence = Math.max(t.idConfidence || 0, conf);
    if (fingerprint && conf >= 0.95 && !t.fingerprint) t.fingerprint = fingerprint;
    s.tagId = tagId; s.linkTriedAt = at;
    log({ type: "tracked-park", at, tag: tagId, spaceId, conf: +conf.toFixed(3) });
    return s;
  }

  // ---- driver requests and holds ----
  /** Hold a space for one driver until `until`; false if someone else holds it now. */
  function hold(spaceId, by, until, now) {
    const s = S.get(spaceId);
    if (!s || s.lock) return false;
    if (s.hold && s.hold.by !== by && s.hold.until > now) return false;
    s.hold = { by, until };
    return true;
  }
  function isHeldByOther(spaceId, by, now) {
    const h = S.get(spaceId)?.hold;
    return Boolean(h && h.until > now && h.by !== by);
  }
  function release(spaceId, by) {
    const s = S.get(spaceId);
    if (s?.hold && (by == null || s.hold.by === by)) s.hold = null;
  }
  function request(spaceIds, by, until) { for (const id of spaceIds) requested.set(id, { by, until }); }

  // ---- reconciliation ----
  /**
   * Gate count vs the map: if the cars inside (gates) and the expected number
   * of taken spaces disagree by more than chance, ask for looks at the most
   * uncertain, stalest spaces, and nudge the beliefs of spaces nobody has
   * looked at for 10 min halfway toward the count.
   */
  function reconcile(now, { maxRequests = 40 } = {}) {
    if (tags) {
      for (const t of tags.resolveUnmatched(now)) {
        if (!t.confirmedSpace) continue;
        const s = S.get(t.confirmedSpace);
        if (!s || s.tagId !== t.id) continue;
        s.tagId = null;
        observeLeft({ spaceId: t.confirmedSpace, at: now, source: "gate-exit", conf: 0.85 });
        log({ type: "exit-resolved-later", at: now, spaceId: t.confirmedSpace });
      }
    }
    if (inside === null) return null;
    let exp = 0, varr = 0;
    for (const s of S.values()) { const p = pNow(s, now); exp += p; varr += p * (1 - p); }
    const gap = inside - exp, tol = Math.max(3, 2 * Math.sqrt(varr) + 0.01 * total);
    if (Math.abs(gap) <= tol) return { gap, tol, acted: false };
    const stale = [...S.values()].filter((s) => now - s.obsAt > 600);
    // nudge: one shared logit shift for stale spaces, halfway to the gap
    if (stale.length) {
      const want = gap / 2;
      let lo = -3, hi = 3;
      const sumShift = (d) => stale.reduce((a, s) => a + sigmoid(logit(clampP(pNow(s, now))) + d) - pNow(s, now), 0);
      for (let i = 0; i < 30; i += 1) { const m = (lo + hi) / 2; if (sumShift(m) < want) lo = m; else hi = m; }
      const d = (lo + hi) / 2;
      for (const s of stale) { settle(s, now); s.p = clampP(sigmoid(logit(s.p) + d)); }
    }
    const ranked = [...S.values()].map((s) => { const p = pNow(s, now); return { s, w: p * (1 - p) * Math.min(4, 1 + (now - s.obsAt) / 900) }; })
      .sort((a, b) => b.w - a.w).slice(0, maxRequests);
    for (const r of ranked) requestVerify(r.s.id, "count", 5, now);
    log({ type: "reconcile", at: now, inside, expected: +exp.toFixed(1), gap: +gap.toFixed(1) });
    return { gap, tol, acted: true };
  }

  // ---- reads ----
  function space(id, now) {
    const s = S.get(id);
    if (!s) return null;
    return { id, x: s.x, y: s.y, zone: s.zone, lat: s.lat, lon: s.lon, p: pNow(s, now), state: stateOf(s, now),
      locked: Boolean(s.lock), checking: Boolean(s.lock?.checking), tagId: s.tagId, verifiedAt: Number.isFinite(s.obsAt) ? s.obsAt : null, source: s.source, conf: s.conf,
      hold: s.hold && s.hold.until > now ? s.hold : null };
  }
  function* all(now) { for (const id of S.keys()) yield space(id, now); }
  function zoneSummary(now) {
    const z = new Map();
    for (const s of S.values()) {
      const k = s.zone ?? "lot";
      const e = z.get(k) || { zone: k, spaces: 0, expectedFree: 0, verifiedFree: 0, likelyFree: 0, unknown: 0, x: 0, y: 0, turnover: 0 };
      const st = stateOf(s, now), p = pNow(s, now);
      e.spaces += 1; e.x += s.x; e.y += s.y;
      if (st !== "assigned" && !s.lock) e.expectedFree += 1 - p;
      if (st === "verified-available") e.verifiedFree += 1;
      if (st === "likely-available") e.likelyFree += 1;
      if (st === "unknown") e.unknown += 1;
      if (now - s.lastFlipAt < 1800) e.turnover += 1;
      z.set(k, e);
    }
    for (const e of z.values()) { e.x /= e.spaces; e.y /= e.spaces; }
    return [...z.values()];
  }

  return {
    observe, observeLeft, observeSomewhere, cameraReading, needsFingerprint, gateEntry, gateExit, setInside, reconcile,
    hold, release, isHeldByOther, request, space, all, zoneSummary,
    pNow: (id, now) => pNow(S.get(id), now),
    stateOf: (id, now) => stateOf(S.get(id), now),
    raw: (id) => S.get(id),
    ids: () => [...S.keys()],
    verifyRequests: () => verify,
    requestVerify: (id, reason, weight, now) => requestVerify(id, reason, weight, now),
    trackedPark,
    requested: () => requested,
    clearVerify: (id) => verify.delete(id),
    events: () => events,
    rates: (now, zone = null) => ({ lambda: lambda(now) * (zone == null ? 1 : zoneFactor(zone)), mu, arrivalsPerSec }),
    get inside() { return inside; },
    tags,
  };
}
