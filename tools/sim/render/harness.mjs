// Node side of the rendered-camera test: starts the app's Vite dev server (so
// the page uses the app's real detector code and model files) and a headless
// browser, and gives back shoot(): one rendered, detected camera picture.
import { createServer } from "vite";
import { createRequire } from "node:module";
import path from "node:path";
import { W, H, lot, mpu, stalls } from "../simCore.mjs";

// Playwright is installed globally in the test machines, so it is required (not imported)
const { chromium } = createRequire(import.meta.url)("playwright");
const root = path.resolve(import.meta.dirname, "../../..");
const NAMES = { "building-mosque": 9 };

export function lotData(layoutViews) {
  const xs = stalls.flatMap((s) => s.poly.map((p) => p.x)), ys = stalls.flatMap((s) => s.poly.map((p) => p.y));
  return {
    W, H,
    stalls: stalls.map((s) => ({ poly: s.poly })),
    lanes: lot.lanes.map((l) => l.points.map((q) => ({ x: q.x * mpu, y: q.y * mpu }))),
    // heights are not in the plan: about 9 m for the mosque, 6 m for the others (as in the viewer)
    buildings: lot.footprints.map((f) => ({ h: NAMES[f.id] || 6, points: f.points.map((q) => ({ x: q.x * mpu, y: q.y * mpu })) })),
    poles: layoutViews.map((l) => ({ x: l.x, y: l.y, h: l.h, ax: l.aim.x, ay: l.aim.y })),
    extent: [Math.min(...xs) - 12, Math.min(...ys) - 14, Math.max(...xs) + 12, Math.max(...ys) + 14],
  };
}

export async function openRenderer(layoutViews, { port = 4191 } = {}) {
  const server = await createServer({
    root, configFile: path.join(root, "vite.config.js"), logLevel: "error",
    server: { port, strictPort: true, headers: { "Cross-Origin-Opener-Policy": "same-origin", "Cross-Origin-Embedder-Policy": "require-corp" } },
  });
  await server.listen();
  const browser = await chromium.launch({ args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"] });
  const page = await browser.newPage();
  const logs = [];
  page.on("console", (m) => logs.push(m.text()));
  page.on("pageerror", (e) => logs.push(String(e)));
  await page.goto(`http://localhost:${port}/tools/sim/render/index.html`);
  await page.waitForFunction(() => window.pageReady, null, { timeout: 120000 }).catch((e) => { throw new Error(`${e.message}\n${logs.join("\n")}`); });
  await page.evaluate((d) => window.setLot(d), lotData(layoutViews));
  const det = await page.evaluate(() => window.warmDetector());
  return {
    detector: det, logs, page,
    /** cam: a simCore camera; cars: [{cx,cy,a,L,Wd,Hh}] */
    shoot: (cam, cars, { mode = "noon", seed = 1, detect = true, small = 0, jpeg = false } = {}) =>
      page.evaluate((o) => window.shoot(o), {
        cam: { p: cam.p, f: cam.f, u: cam.u, r: cam.r, fx: cam.fx },
        cars: cars.map((c) => ({ x: c.cx, y: c.cy, a: c.a, L: c.L, Wd: c.Wd, Hh: c.Hh, flip: c.flip ?? false, seed: c.seed })),
        mode, seed, detect, small, jpeg,
      }),
    close: async () => { await browser.close(); await server.close(); },
  };
}
