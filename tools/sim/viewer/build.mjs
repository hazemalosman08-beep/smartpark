// Builds the simulation viewer: SmartPark's lot and camera-reading code plus
// the simulated day, bundled for the browser as sim.js next to index.html.
//   node tools/sim/viewer/build.mjs [outDir]   (default: tools/sim/viewer/dist)
import { build } from "vite";
import { copyFileSync } from "node:fs";
import path from "node:path";
const root = path.resolve(import.meta.dirname, "../../..");
const out = path.resolve(process.argv[2] || path.join(root, "tools/sim/viewer/dist"));
await build({
  root, configFile: false, publicDir: false, logLevel: "error",
  resolve: { alias: { "@": path.join(root, "src") } },
  build: { outDir: out, emptyOutDir: true, minify: true, lib: { entry: path.join(root, "tools/sim/viewer/entry.mjs"), name: "SmartParkSim", formats: ["iife"], fileName: () => "sim.js" } },
});
copyFileSync(path.join(root, "tools/sim/viewer/index.html"), path.join(out, "index.html"));
console.log(`built ${out}`);
