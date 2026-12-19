// Deterministic event-level replays. No real observations or phone inputs.
import assert from "node:assert/strict";
import { createOccupancyEngine } from "../../../src/lib/hybrid/occupancyEngine.js";
import { createTagRegistry } from "../../../src/lib/hybrid/tags.js";
import { chooseSpace } from "../../../src/lib/hybrid/navigator.js";
const seed = 271832;
let x = seed;
const rand = () => (x = (Math.imul(x, 1664525) + 1013904223) >>> 0) / 4294967296;
const spaces = [{ id: "a", x: 1, y: 1 }];
const options = { by: "driver", from: { x: 0, y: 0 }, destination: { x: 5, y: 2 }, minArriveFree: 0.98 };
const fingerprint = { color: [1, ...Array(15).fill(0)], size: [4.7, 1.85, 1.45] };
function lot() {
  const e = createOccupancyEngine({ spaces, tags: createTagRegistry({ rand }) });
  const t = e.gateEntry({ at: 0, fingerprint });
  e.trackedPark({ spaceId: "a", at: 40, tagId: t.id });
  return e;
}
const offer = (e, now) => chooseSpace(e, spaces, { ...options, now }).kind === "space";
const look = (e, at, occupied = false, visible = true) => e.cameraReading({ spaceId: "a", at, occupied, visible });
const cases = {};
for (const name of [
  "unseen",
  "lookalikeExit",
  "replacement",
  "oneFalseClear",
  "verifiedExit",
  "missedExitOrInternalMove",
]) {
  const n = 1000;
  const record = (cases[name] = { trials: n, prematureUnlocks: 0, prematureOffers: 0, verifiedReopens: 0 });
  const shouldOpen = name === "verifiedExit" || name === "missedExitOrInternalMove";
  for (let k = 0; k < n; k++) {
    const e = lot();
    let at = 120 + rand() * 7080;
    const check = () => {
      if (!e.space("a", at).locked) record.prematureUnlocks++;
      if (offer(e, at)) record.prematureOffers++;
    };
    look(e, at, false, false);
    check();
    at += 2;
    if (name === "verifiedExit" || name === "replacement") assert.equal(e.gateExit({ at, fingerprint }).sure, true);
    if (name === "lookalikeExit") {
      e.gateEntry({ at: at - 40, fingerprint });
      assert.equal(e.gateExit({ at, fingerprint }).sure, false);
    }
    check();
    at += 2 + rand() * 20;
    if (shouldOpen || name === "replacement" || name === "oneFalseClear") look(e, at);
    else look(e, at, false, false);
    check();
    at += 1.5 + rand() * 28;
    if (shouldOpen) {
      look(e, at);
      if (name === "missedExitOrInternalMove") {
        check();
        at += 1.5 + rand() * 28;
        look(e, at);
      }
      if (!e.space("a", at).locked && offer(e, at)) record.verifiedReopens++;
    } else {
      if (name === "replacement" || name === "oneFalseClear") look(e, at, true);
      else look(e, at, false, false);
      check();
    }
  }
  assert.equal(record.prematureUnlocks + record.prematureOffers, 0);
  assert.equal(record.verifiedReopens, shouldOpen ? n : 0);
}
// No real exit. Simulate three inspections while the vehicle remains parked.
// The two-look comparator uses the same lock but always allows two clears,
// isolating the effect of the new extra look. Count any unsafe offer during
// the window, even when the next frame corrects it.
const stress = [];
for (const repeat of [0.02, 0.5]) {
  const r = {
    trials: 10000,
    looks: 3,
    initialErrorProbability: 0.02,
    repeatErrorProbability: repeat,
    twoCheckUnsafeOffers: 0,
    threeCheckUnsafeOffers: 0,
  };
  for (let i = 0; i < r.trials; i++) {
    const pair = [lot(), lot()];
    let miss = false;
    const unsafe = [false, false];
    for (const at of [600, 603, 606]) {
      miss = rand() < (miss ? repeat : 0.02);
      for (let j = 0; j < 2; j++) {
        const e = pair[j];
        // Test-only counterfactual. Leave all sensor and probability inputs equal.
        if (j === 0 && e.raw("a").lock) e.raw("a").lock.checking = true;
        look(e, at, !miss);
        if (offer(e, at)) unsafe[j] = true;
      }
    }
    if (unsafe[0]) r.twoCheckUnsafeOffers++;
    if (unsafe[1]) r.threeCheckUnsafeOffers++;
  }
  stress.push(r);
}
console.log(
  JSON.stringify(
    { seed, scope: "Synthetic single-space gate and visibility events. No measured error rates.", cases, stress },
    null,
    2,
  ),
);
