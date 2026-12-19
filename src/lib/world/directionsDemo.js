import { builtInLots } from "../builtInLots.js";
import { osmIdOf } from "./lotDrafts.js";
import { siteBuildings } from "./siteBuildings.js";
import { eligibleSpace } from "../vision/traffic.js";
import { closestSpace } from "./parkingTarget.js";
import { feedStatuses, readingFromSpaces } from "../campusFeeds.js";
import { sampleCalibration } from "../vision/lot.js";
import { planFromWorldLot, testTarget } from "./testPlan.js";

// Only use a built-in layout for its mapped lots or an explicitly selected
// building while lots are loading. Never replace existing stall geometry.
export function demoPreset(worldLot, building) {
  if (!worldLot) return building?.demoFeedId && builtInLots().find(f => f.id === building.demoFeedId);
  if (worldLot.spaces?.length || !worldLot.id) return null;
  const id = osmIdOf(worldLot.id, worldLot.source) || worldLot.id;
  return builtInLots().find(f => f.lotIds.includes(id));
}

// A disposable trip for the guide. Never register this with campus or camera feeds.
export function directionsDemo(worldLot = null, previous = null, random = Math.random, destination = previous?.destination || null, plan = null) {
  const preset = !plan && !previous && demoPreset(worldLot, destination);
  const auto = previous?.auto || preset?.auto;
  // The mapped footprint replaces the sketch in the disposable copy only.
  if (preset && !destination) destination = siteBuildings.find(b => b.demoFeedId === preset.id);
  const calibration = previous?.calibration || plan || (preset
    ? { ...preset.calibration, buildings: [], building: null, footprints: [] }
    : worldLot ? planFromWorldLot(worldLot) : { ...sampleCalibration(), building: { x: 70, y: 1, name: "Sample building" } });
  if (!calibration || calibration.stalls.length < 2) return null;
  const stalls = calibration.stalls;
  const rate = 0.45 + 0.45 * random();
  const taken = new Set(stalls.filter(() => random() < rate).map(s => s.id));
  const allowed = s => eligibleSpace(s);
  const fresh = s => allowed(s) && s.id !== previous?.targetId;
  if (previous) taken.add(previous.targetId);
  // Give the normal guide a reachable free target. Even a very small lot can
  // roll all occupied, so in that case open a reachable space for this trial.
  const targetId = testTarget(calibration, random, s => fresh(s) && !taken.has(s.id))
    || testTarget(calibration, random, fresh)
    || testTarget(calibration, random, allowed);
  if (!targetId) return null;
  taken.delete(targetId);
  if (!taken.size) taken.add(stalls.find(s => s.id !== targetId).id);
  const reading = readingFromSpaces(stalls.map(s => [s.id, taken.has(s.id) ? "o" : "f"]), Date.now());
  const goal = closestSpace({ calibration, auto }, destination, feedStatuses({ reading }));
  return {
    id: "driver-directions-test", demo: true, calibration, auto, reading, targetId: goal?.targetId || targetId, goal, destination, landmarks: previous?.landmarks,
    lotName: previous?.lotName || preset?.lotName || (worldLot ? worldLot.name || "Selected lot" : "Sample lot"),
  };
}

// A local test event. Leave the route mounted so it can react to the same
// transition a real camera reading would produce, even if the lot fills up.
export function takeDemoSpace(trip,id) {
  if (!trip?.demo || trip.id !== "driver-directions-test") return trip;
  const spaces = trip.reading.spaces.map(([key,status]) => [key, key === id ? "o" : status]);
  return { ...trip, reading:readingFromSpaces(spaces,Date.now()) };
}
