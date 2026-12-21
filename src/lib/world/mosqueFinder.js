// Read-only scenario for Find my car. The connected plan uses the same
// schematic rows as the simulator. Map credits in siteBuildings and lotLinks.
import { deriveLot } from "../vision/lot.js";
import { lotMemory, offset, bearingToCar } from "../finder.js";
import { mosqueLots, mosque, driveway, mosqueAccess, east } from "./lotLinks.js";
import { linkedPlan } from "./linkedPlan.js";
import { withGuideLandmarks } from "./guideLandmarks.js";
import { projector } from "./parkingTarget.js";

// This is the approach to the north side of the mapped footprint. The
// site data doesn't establish an exact pedestrian door or an accessible route.
const northApproach = [-83.401454, 42.499317];
export const mosqueStarts = [
  { id: "building", label: "North entrance (approx.)", point: northApproach },
  ...mosqueAccess.map((g) => ({ id: g.id === east ? "east" : "west", label: g.label, point: g.path[0] })),
];

export function mosqueFinder(id) {
  const calibration = linkedPlan({ first: mosqueLots[0], second: mosqueLots[1], link: driveway });
  if (!calibration) return null;
  const feed = { calibration },
    project = projector(feed);
  const lot = withGuideLandmarks(deriveLot(calibration), feed, mosque, [], 220);
  const stall = lot.stalls.find((s) => s.label === "E-G29");
  if (!stall || !project) return null;
  const point = project(stall.centroid);
  const layout = lotMemory(lot, stall, project);
  if (!layout?.geographic) return null;
  layout.parked = lot.stalls.flatMap((_, i) => (i !== layout.target && (i * 19 + 7) % 31 < 18 ? [i] : []));
  const start = mosqueStarts.find((s) => s.id === id) || mosqueStarts[0];
  const [x, y] = offset(point, start.point);
  const position = { x, y, accuracy: 0 };
  return {
    simulated: true,
    layout,
    point,
    label: stall.label,
    lotName: mosque.name,
    practiceStart: {
      id: start.id,
      label: start.label,
      position,
      heading: 0,
      distance: Math.round(Math.hypot(x, y)),
      bearing: Math.round(bearingToCar(position)),
    },
  };
}
