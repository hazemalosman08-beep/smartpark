// Equipment and installation costs for comparing configurations.
//
// PLACEHOLDER PRICES. These are round numbers for comparing layouts, NOT
// vendor quotes and NOT researched market prices. Replace every value with
// real quotes for your site before using any cost figure to decide anything.
// Edit here, or pass your own table to costOf().
export const PLACEHOLDER_PRICES = {
  currency: "USD (placeholder)",
  fixedCamera: { "4k": 600, "8k": 1500 },
  ptzCamera: { "4k": 3000, "8k": 7000 }, // 30x optical zoom class
  gateCameraPerLane: 800, lanesPerGate: 2, // one in, one out
  newPoleBase: 6000, newPolePerMetre: 400, // pole + foundation
  newPoleSiteWork: 5000, // trenching, power and network to a new pole
  mountExistingPole: 800, // bracket + power tap / PoE on a light pole
  mountRoof: 1200,
  installPerCamera: 400,
  computePerStream: 250, // edge compute capacity per live stream (capex)
  phoneDetection: 0, // runs on the drivers' own phones
  // per year
  maintenanceShareOfCameraCost: 0.08,
  ptzMechanicalPerYear: 300, // PTZ motors, slip rings, re-calibration
  polePerYear: 100,
  networkPerCameraPerMonth: 10,
  years: 5, // total cost of ownership horizon
};

/**
 * Cost of a set-up. kit: { fixed: [{ newPole, h, mount, x, y }], ptz: [...], res: { fixed, ptz }, gates }
 * Cameras on the same new pole share it. Returns { capex, perYear, tco, lines }.
 */
export function costOf(kit, prices = PLACEHOLDER_PRICES) {
  const p = prices;
  const lines = [];
  const add = (what, n, unit) => { if (n) lines.push({ what, n, unit, total: n * unit }); };
  const poles = new Map();
  let mounts = { light: 0, roof: 0 };
  for (const [kind, list] of [["fixed", kit.fixed || []], ["ptz", kit.ptz || []]]) {
    for (const c of list) {
      if (c.newPole || c.mount?.startsWith("new")) poles.set(`${c.x.toFixed(1)},${c.y.toFixed(1)}`, c.h);
      else if (c.mount === "roof") mounts.roof += 1;
      else if (c.mount === "light") mounts.light += 1;
    }
    const res = kit.res?.[kind] || "4k";
    add(`${kind === "ptz" ? "PTZ" : "Fixed"} cameras (${res})`, list.length, kind === "ptz" ? p.ptzCamera[res] : p.fixedCamera[res]);
  }
  for (const h of new Set(poles.values())) add(`New ${h} m poles (incl. foundation)`, [...poles.values()].filter((x) => x === h).length, p.newPoleBase + p.newPolePerMetre * h);
  add("Site work per new pole (trench, power, network)", poles.size, p.newPoleSiteWork);
  add("Mounts on existing light poles", mounts.light, p.mountExistingPole);
  add("Rooftop mounts", mounts.roof, p.mountRoof);
  const gateCams = (kit.gates || 0) * p.lanesPerGate;
  add("Entrance/exit cameras", gateCams, p.gateCameraPerLane);
  const cams = (kit.fixed?.length || 0) + (kit.ptz?.length || 0) + gateCams;
  add("Installation per camera", cams, p.installPerCamera);
  add("Edge compute per stream", cams, p.computePerStream);
  const capex = lines.reduce((a, l) => a + l.total, 0);
  const camCapex = lines.filter((l) => /cameras/i.test(l.what)).reduce((a, l) => a + l.total, 0);
  const perYear = camCapex * p.maintenanceShareOfCameraCost + (kit.ptz?.length || 0) * p.ptzMechanicalPerYear + poles.size * p.polePerYear + cams * p.networkPerCameraPerMonth * 12;
  return { capex, perYear, tco: capex + perYear * p.years, lines, newPoles: poles.size, cameras: cams, placeholder: true };
}
