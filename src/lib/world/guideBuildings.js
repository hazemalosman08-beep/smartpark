import { siteBuildings } from "./siteBuildings.js";
import { containsBuilding } from "./buildingSearch.js";
import { parkingDestination } from "./parkingTarget.js";
import { distToLot, distM } from "./worldHost.js";

// Match existing POIs to actual roofs, including locations where the map
// supplies a separate pin and a grouped, unnamed building layer.
export function guideBuildings(lot, chosen, options = [], pins = []) {
  const local = siteBuildings.filter((b) => distToLot(b.centre, lot) <= 350);
  const shapes = [...local];
  for (const b of options) {
    if (!b.shape?.ring) {
      shapes.push(b);
      continue;
    }
    // Vector tiles may repeat the same footprint with a different label anchor.
    if (
      local.some(
        (s) => containsBuilding(b.shape, s.centre) && b.shape.ring.some((p) => distM(p, s.shape.ring[0]) < 1),
      )
    )
      continue;
    const pin = b.name === "Nearest building" && pins.find((p) => containsBuilding(b.shape, p.centre));
    shapes.push(pin ? { ...b, name: pin.name, centre: pin.centre } : b);
  }
  let destination = chosen;
  if (chosen && !chosen.shape?.ring) {
    const roof = shapes.find((b) => containsBuilding(b.shape, chosen.centre));
    if (roof) destination = { ...chosen, shape: roof.shape, centre: roof.centre };
  }
  if (!destination) destination = parkingDestination(lot, null, shapes);
  const landmarks = [...shapes, ...pins].filter((b) => distToLot(b.centre, lot) <= 350);
  return { destination, landmarks };
}
