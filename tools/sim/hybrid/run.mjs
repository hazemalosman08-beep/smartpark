// Monte Carlo runs of the hybrid simulation, several at once (worker threads).
//   node tools/sim/hybrid/run.mjs <plan> [--workers 4]
// Plans are in plans.mjs. Each run's result is one line of
// tools/sim/hybrid/results/<plan>.jsonl (runs already there are skipped, so a
// stopped batch can be resumed). Summaries: node tools/sim/hybrid/summarize.mjs <plan>
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));

if (!isMainThread) {
  const { createWorld } = await import("../../../src/lib/hybrid/sim/world.js");
  const { mosqueLot } = await import("../../../src/lib/hybrid/sim/mosqueLot.js");
  const { costOf } = await import("../../../src/lib/hybrid/sim/costs.js");
  parentPort.on("message", (job) => {
    const t = Date.now();
    try {
      const params = { ...job.params };
      if (params.lot === "mosque") params.lot = mosqueLot();
      const w = createWorld(params);
      const r = w.run();
      const kit = { fixed: w.cams.fixed, ptz: w.cams.ptz, res: { fixed: w.params.fixed.res, ptz: w.params.ptz.res }, gates: r.cameras.gates };
      const cost = costOf(kit);
      parentPort.postMessage({ key: job.key, tags: job.tags, ...r, cost: { capex: cost.capex, perYear: cost.perYear, tco: cost.tco, newPoles: cost.newPoles, cameras: cost.cameras }, sec: (Date.now() - t) / 1000 });
    } catch (e) {
      parentPort.postMessage({ key: job.key, error: String(e.stack || e) });
    }
  });
} else {
  const plan = process.argv[2];
  const wi = process.argv.indexOf("--workers");
  const workers = wi > 0 ? Number(process.argv[wi + 1]) : 4;
  const { PLANS } = await import("./plans.mjs");
  if (!PLANS[plan]) { console.error(`plans: ${Object.keys(PLANS).join(", ")}`); process.exit(1); }
  const jobs = PLANS[plan]();
  const dir = path.join(here, "results");
  fs.mkdirSync(dir, { recursive: true });
  const out = path.join(dir, `${plan}.jsonl`);
  const done = new Set(fs.existsSync(out) ? fs.readFileSync(out, "utf8").split("\n").filter(Boolean).map((l) => JSON.parse(l).key) : []);
  const todo = jobs.filter((j) => !done.has(j.key)).sort((a, b) => (b.params.n || 300) - (a.params.n || 300)); // big ones first
  console.log(`${plan}: ${jobs.length} runs, ${todo.length} to do, ${workers} workers`);
  let next = 0, finished = 0;
  const start = Date.now();
  await Promise.all(Array.from({ length: Math.min(workers, todo.length) }, () => new Promise((resolve) => {
    const w = new Worker(fileURLToPath(import.meta.url));
    const feed = () => { if (next >= todo.length) { w.terminate(); resolve(); return; } w.postMessage(todo[next++]); };
    w.on("message", (r) => {
      finished += 1;
      if (r.error) console.error(r.key, r.error);
      else fs.appendFileSync(out, `${JSON.stringify(r)}\n`);
      console.log(`[${finished}/${todo.length}] ${r.key} ${r.sec ?? ""}s (${((Date.now() - start) / 60000).toFixed(1)} min)`);
      feed();
    });
    w.on("error", (e) => { console.error(e); feed(); });
    feed();
  })));
  console.log("DONE", plan);
}
