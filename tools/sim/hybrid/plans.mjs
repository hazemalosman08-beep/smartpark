import fs from "node:fs";
// The experiment plans for run.mjs. A job: { key (unique), tags (for grouping), params (createWorld) }.
const SIZES = [100, 250, 500, 1000, 2500, 5000];
const seedsFor = (n) => (n >= 2500 ? 3 : 6);
const job = (tags, params, seed) => ({ key: `${Object.entries(tags).map(([k, v]) => `${k}=${v}`).join(",")},seed=${seed}`, tags, params: { ...params, seed } });

export const PLANS = {
  // A-F on every lot size at peak demand, 25% of drivers using SmartPark.
  configs: () => {
    const out = [];
    for (const n of SIZES) for (const config of ["A", "B", "C", "D", "E", "F"]) for (let s = 1; s <= seedsFor(n); s += 1) out.push(job({ n, config }, { n, config, scenario: "peak", adoption: 0.25 }, s));
    return out;
  },
  // Smartphone adoption 0..100% (1,000 spaces, peak).
  adoption: () => {
    const out = [];
    for (const adoption of [0, 0.1, 0.25, 0.5, 0.75, 1]) for (const config of ["D", "E", "F"]) for (let s = 1; s <= 5; s += 1) out.push(job({ config, adoption }, { n: 1000, config, scenario: "peak", adoption }, s));
    return out;
  },
  // Traffic patterns and failure / weather / error cases (1,000 spaces).
  scenarios: () => {
    const cases = {
      normal: { scenario: "normal" }, peak: { scenario: "peak" }, class: { scenario: "class" }, mall: { scenario: "mall" },
      rain: { scenario: "peak", weather: "rain" }, snow: { scenario: "peak", weather: "snow" }, night: { scenario: "peak", weather: "night" },
      "camera-failure-25%": { scenario: "peak", failures: { ptzShare: 0.25, fixedShare: 0.25, at: 4000 } },
      "lookalikes-40%": { scenario: "peak", lookalikeShare: 0.4 },
      "gps-12m": { scenario: "peak", gpsSigma: 12 },
      "ignore-advice-50%": { scenario: "peak", follow: 0.5 },
      "space-changes-15%": { scenario: "peak", moveShare: 0.15 },
      "trees-15%": { scenario: "peak", treeShare: 0.15 },
      "reid-colour-size-only": { scenario: "peak", reid: "colour-size" },
      "reid-weaker-embedding": { scenario: "peak", reidNoise: 0.55 },
    };
    const out = [];
    for (const [name, p] of Object.entries(cases)) for (const config of ["A", "E", "F"]) for (let s = 1; s <= 4; s += 1) out.push(job({ case: name, config }, { n: 1000, config, adoption: 0.25, ...p }, s));
    return out;
  },
  // PTZ design space: spaces per camera, mounting, zoom, rotation speed.
  ptzdesign: () => {
    const out = [];
    const mounts = { "light-poles-10m": { mounts: ["light"] }, "new-poles-20m": { mounts: ["new"], height: 20 }, "new-poles-30m": { mounts: ["new"], height: 30 }, "any-20m": { mounts: ["light", "roof", "new"], height: 20 } };
    for (const n of [250, 1000, 5000]) for (const per of [60, 90, 125, 180, 250]) for (const [m, mp] of Object.entries(mounts)) {
      const count = Math.max(1, Math.round(n / per));
      for (let s = 1; s <= 3; s += 1) out.push(job({ n, per, mount: m, config: "F" }, { n, config: "F", scenario: "peak", adoption: 0.25, ptz: { count, ...mp } }, s));
    }
    return out;
  },
  ptzspeed: () => {
    const out = [];
    for (const panSpeed of [40, 100, 300]) for (const maxZoom of [12, 30]) for (const res of ["4k", "8k"]) for (let s = 1; s <= 3; s += 1) out.push(job({ panSpeed, maxZoom, res }, { n: 1000, config: "F", scenario: "peak", adoption: 0.25, ptz: { panSpeed, maxZoom, res, count: 8 } }, s));
    return out;
  },
  // Fixed-camera design space (configuration A).
  fixeddesign: () => {
    const out = [];
    for (const n of [250, 1000, 5000]) for (const height of [10, 20, 30]) for (const res of ["4k", "8k"]) for (let s = 1; s <= 3; s += 1) out.push(job({ n, height, res, config: "A" }, { n, config: "A", scenario: "peak", adoption: 0.25, fixed: { height, res } }, s));
    return out;
  },
  // The mosque lot from the fixed-camera study.
  mosque: () => {
    const out = [];
    const baseline = JSON.parse(fs.readFileSync(new URL("./mosque-baseline.json", import.meta.url))).cameras;
    const v = {
      "A-baseline-5cams-20m": { config: "A", fixedCameras: baseline, fixed: { hfov1: 120, minCarPx: 20 } },
      "A-fixed-greedy-20m": { config: "A" },
      "E-2ptz": { config: "E", ptz: { count: 2 } }, "E-3ptz": { config: "E", ptz: { count: 3 } },
      "F-1ptz": { config: "F", ptz: { count: 1 } }, "F-2ptz": { config: "F", ptz: { count: 2 } }, "F-3ptz": { config: "F", ptz: { count: 3 } },
      "F-2ptz-30m": { config: "F", ptz: { count: 2, height: 30, mounts: ["new"] } },
    };
    for (const [name, p] of Object.entries(v)) for (const scenario of ["peak", "normal"]) for (let s = 1; s <= 6; s += 1) out.push(job({ lot: "mosque", variant: name, scenario }, { lot: "mosque", scenario, adoption: 0.25, ...p }, s));
    return out;
  },
};
