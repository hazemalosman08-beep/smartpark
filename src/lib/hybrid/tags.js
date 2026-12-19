// Temporary vehicle tags from the entrance and exit cameras.
//
// Every car that drives in gets a random tag (no plate, no permanent identity)
// with its appearance fingerprint and entry time. PTZ cameras later link a
// parked car to its tag; the exit camera matches a leaving car against the
// tags, and a sure match requests a space recheck and DELETES the tag.
//
// "Sure" means, because many cars look alike (white, black, grey):
//   the best match is close enough (score >= minScore), and
//   its share of the evidence is high: posterior = w_best / sum(w), with
//   w = score^3 * prior, is at least `minPosterior`. (The power 3 was tuned
//   in simulation: with 250 cars inside, 59% of exits matched, all of those
//   correctly; with 1,000 cars at night, 11% matched, 97% correctly.) With 50
//   identical white sedans inside, none of them is ever "sure".
// Prior: a car seen parked in its space moments ago is unlikely to be the one
// at the exit; a car seen gone from its space (or whose phone drove off) is likely.
// An unsure exit is kept as an "unmatched exit" with its candidates, so the
// engine can send a PTZ camera to look at those candidates' spaces.
import { blend, similarity } from "./appearance.js";

const POWER = 3;
const domBin = (fp) => { if (!fp?.color) return -1; let b = 0; for (let i = 1; i < fp.color.length; i += 1) if (fp.color[i] > fp.color[b]) b = i; return b; };
// Main colours that can be confused: neighbouring greys, neighbouring hues, and a hue with the mid greys (dusk, shade).
const compatibleBins = (b) => {
  if (b < 0) return [-1];
  if (b >= 12) return [b - 1, b, b + 1].filter((x) => x >= 12 && x <= 15).concat(b === 13 || b === 14 ? [...Array(12).keys()] : [], [-1]);
  return [(b + 11) % 12, b, (b + 1) % 12, 13, 14, -1];
};

const randomTag = (rand) => {
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "T-";
  for (let i = 0; i < 5; i += 1) s += abc[Math.floor(rand() * abc.length)];
  return s;
};

export function createTagRegistry({
  minScore = 0.02,
  minPosterior = 0.85,
  minStaySec = 20, // a car can't leave before this long after entering
  maxAgeSec = 36 * 3600, // tags older than this are deleted anyway
  rand = Math.random,
} = {}) {
  const tags = new Map(); // id -> tag
  const bySpace = new Map(); // confirmed space -> tag id
  // tags with no confirmed space (arriving, assigned, unlocated), by main colour
  const loose = new Set();
  const looseBy = new Map(); // colour bin -> Set
  const addLoose = (t) => { loose.add(t); const b = domBin(t.fingerprint); if (!looseBy.has(b)) looseBy.set(b, new Set()); looseBy.get(b).add(t); };
  const delLoose = (t) => { loose.delete(t); looseBy.get(domBin(t.fingerprint))?.delete(t); };
  const setSpace = (t, spaceId) => {
    if (t.confirmedSpace && bySpace.get(t.confirmedSpace) === t.id) bySpace.delete(t.confirmedSpace);
    t.confirmedSpace = spaceId;
    if (spaceId) { bySpace.set(spaceId, t.id); delLoose(t); } else if (!loose.has(t)) addLoose(t);
  };
  const drop = (id) => { const t = tags.get(id); if (t) { setSpace(t, null); delLoose(t); } return tags.delete(id); };
  // Loose tags whose main colour could be this one's (others score ~0 anyway).
  function* looseLike(fp) {
    for (const b of compatibleBins(domBin(fp))) { const set = looseBy.get(b); if (set) yield* set; }
  }
  const unmatchedExits = []; // { at, fingerprint, candidates: [{id, score}] }

  function enter({ at, gateId = null, fingerprint = null, position = null }) {
    let id = randomTag(rand);
    while (tags.has(id)) id = randomTag(rand);
    const tag = {
      id, enteredAt: at, gateId, fingerprint, readings: fingerprint ? 1 : 0,
      assignedSpace: null, confirmedSpace: null, lastPosition: position, lastSeenAt: at,
      idConfidence: fingerprint ? 0.5 : 0.2, status: "arriving",
    };
    tags.set(id, tag);
    addLoose(tag);
    return tag;
  }

  /** Scores of `fingerprint` against tags (filter: tag -> bool), best first. */
  function rank(fingerprint, filter = () => true, pool = tags.values()) {
    const out = [];
    for (const t of pool) if (filter(t)) out.push({ id: t.id, score: similarity(fingerprint, t.fingerprint) });
    return out.sort((a, b) => b.score - a.score);
  }
  const decide = (ranked, priorOf = () => 1) => {
    const best = ranked[0];
    if (!best || best.score < minScore) return { sure: false, best: best || null, gap: 0 };
    let sum = 0, wBest = 0;
    for (const r of ranked) {
      const w = r.score ** POWER * priorOf(r.id);
      sum += w;
      r.post = w;
    }
    for (const r of ranked) r.post /= sum;
    const top = ranked.reduce((a, b) => (b.post > a.post ? b : a));
    wBest = top.post;
    return { sure: wBest >= minPosterior && top.score >= minScore, best: top, gap: wBest };
  };
  const exitPrior = (at) => (id) => {
    const t = tags.get(id);
    if (!t) return 1;
    if (t.status === "unlocated" || t.leaving) return 2;
    if (t.status === "parked" && at - t.lastSeenAt < 60) return 0.15;
    return 1;
  };

  /**
   * A car left. Returns { tag, sure, candidates }. A sure match: the tag is
   * deleted (its fingerprint with it) and returned so its space can be checked.
   */
  function exit({ at, fingerprint }) {
    const ranked = rank(fingerprint, (t) => at - t.enteredAt >= minStaySec);
    const d = decide(ranked, exitPrior(at));
    if (d.sure) {
      const tag = tags.get(d.best.id);
      const space = tag.confirmedSpace;
      drop(tag.id);
      tag.confirmedSpace = space;
      return { tag: { ...tag, fingerprint: null, status: "departed" }, sure: true, score: d.best.score, posterior: d.gap, candidates: ranked.slice(0, 3) };
    }
    const candidates = ranked.slice().sort((a, b) => (b.post || 0) - (a.post || 0)).slice(0, 4).filter((c) => (c.post || 0) >= 0.05);
    unmatchedExits.push({ at, fingerprint, candidates });
    return { tag: null, sure: false, candidates };
  }

  /**
   * A PTZ camera saw a car parked in `spaceId`. Links it to a tag:
   *  - the tag already in that space, if the car still looks the same;
   *  - else the best sure match among cars not yet seen parked
   *    (or, if `allowMoved`, any tag: a car that moved).
   * Returns { tag, sure, moved: fromSpace | null, replaced: tagId | null }.
   */
  function observeParked({ at, spaceId, fingerprint, position = null, allowMoved = true, freshSince = null }) {
    const here = bySpace.has(spaceId) ? tags.get(bySpace.get(spaceId)) : null;
    if (!fingerprint) return { tag: here || null, sure: false, moved: null, replaced: null };
    if (here) {
      // Still the same car? Weigh it against the cars that could have taken
      // its place (just arrived, or seen gone from their space); staying is
      // the usual case, so `here` starts 4x more likely.
      const field = rank(fingerprint, (t) => t !== here && (t.status === "unlocated" || at - t.enteredAt < 1800), looseLike(fingerprint));
      field.push({ id: here.id, score: similarity(fingerprint, here.fingerprint) });
      field.sort((a, b) => b.score - a.score);
      const d0 = decide(field, (id) => (id === here.id ? 4 : 1));
      if (d0.best?.id === here.id && d0.gap >= 0.5) {
        if (d0.gap >= 0.95) { here.fingerprint = blend(here.fingerprint, fingerprint, here.readings); here.readings += 1; }
        here.lastSeenAt = at; here.idConfidence = Math.min(0.99, Math.max(here.idConfidence, d0.gap));
        return { tag: here, sure: true, moved: null, replaced: null };
      }
    }
    // freshSince: the space was seen empty at that time, so this car came in
    // after it: cars that entered long before are unlikely.
    const recency = freshSince == null ? () => 1 : (id) => {
      const t = tags.get(id);
      return t.enteredAt < freshSince - 900 ? 0.05 : 1;
    };
    let d = decide(rank(fingerprint, () => true, looseLike(fingerprint)), recency);
    // a car that moved: only worth a search over every parked car when none
    // of the loose tags looks anything like it
    if (!d.sure && allowMoved && (!d.best || d.best.score < 0.05)) {
      const all = decide(rank(fingerprint, (t) => t.confirmedSpace !== spaceId));
      if (all.sure) d = all;
    }
    // A different car is in a space we thought held `here`: that one left or moved.
    const replaced = here ? here.id : null;
    if (here) { setSpace(here, null); here.status = "unlocated"; here.idConfidence *= 0.5; }
    if (!d.sure) return { tag: null, sure: false, moved: null, replaced, candidates: d.best ? [d.best] : [] };
    const tag = tags.get(d.best.id);
    const moved = tag.confirmedSpace && tag.confirmedSpace !== spaceId ? tag.confirmedSpace : null;
    setSpace(tag, spaceId); tag.status = "parked"; tag.lastSeenAt = at; tag.lastPosition = position;
    if (d.gap >= 0.95) { tag.fingerprint = blend(tag.fingerprint, fingerprint, tag.readings); tag.readings += 1; }
    tag.idConfidence = Math.min(0.99, d.gap);
    return { tag, sure: true, moved, replaced };
  }

  function assign(tagId, spaceId) {
    const t = tags.get(tagId);
    if (t) { t.assignedSpace = spaceId; if (t.status === "arriving") t.status = "assigned"; }
    return t || null;
  }
  /** A phone (or staff) told us this tag's car is in `spaceId`. */
  function confirm(tagId, spaceId, at) {
    const t = tags.get(tagId);
    if (t) { setSpace(t, spaceId); t.status = "parked"; t.lastSeenAt = at; }
    return t || null;
  }
  /** Delete tags that are too old, and unmatched exits older than an hour. */
  function purge(now) {
    for (const t of [...tags.values()]) if (now - t.enteredAt > maxAgeSec) drop(t.id);
    // not seen anywhere for 3 h: the car most likely left without a match
    for (const t of [...loose]) if (now - t.lastSeenAt > 3 * 3600) drop(t.id);
    while (unmatchedExits.length && now - unmatchedExits[0].at > 3600) unmatchedExits.shift();
  }
  /** A tag whose car was resolved some other way (seen leaving its space). */
  function remove(tagId) { return drop(tagId); }
  /**
   * Second look at exits that were not sure: cars seen parked since then
   * can't have been the one leaving, so the field may now be narrow enough.
   * Returns the tags released (deleted) this way.
   */
  function resolveUnmatched(now) {
    const released = [];
    for (let k = unmatchedExits.length - 1; k >= 0; k -= 1) {
      const u = unmatchedExits[k];
      if (now - u.at > 1200) break; // older ones: left to the count reconciliation
      const ranked = rank(u.fingerprint, (t) => u.at - t.enteredAt >= minStaySec && !(t.status === "parked" && t.lastSeenAt > u.at));
      const d = decide(ranked, exitPrior(now));
      if (!d.sure) continue;
      const tag = tags.get(d.best.id);
      const space = tag.confirmedSpace;
      drop(tag.id);
      released.push({ ...tag, confirmedSpace: space, fingerprint: null, status: "departed", exitAt: u.at, posterior: d.gap });
      unmatchedExits.splice(k, 1);
    }
    return released;
  }
  /** Hint: this tag's car is probably on its way out (its phone drove off). */
  function leaving(tagId) { const t = tags.get(tagId); if (t) t.leaving = true; }
  /** The tag's car is no longer where we thought (seen gone from its space). */
  function unlocate(tagId) { const t = tags.get(tagId); if (t) { setSpace(t, null); t.status = "unlocated"; } return t || null; }

  return {
    enter, exit, observeParked, assign, confirm, purge, remove, unlocate, leaving, rank, resolveUnmatched,
    bySpace: (spaceId) => (bySpace.has(spaceId) ? tags.get(bySpace.get(spaceId)) : null),
    get: (id) => tags.get(id) || null,
    list: () => [...tags.values()],
    unmatchedExits: () => unmatchedExits.slice(),
    clearUnmatched: (n = Infinity) => unmatchedExits.splice(0, n),
    get size() { return tags.size; },
  };
}
