import React, { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, Pause, Play, RotateCcw } from "lucide-react";
import { CONFIGS, SCENARIOS, createWorld } from "@/lib/hybrid/sim/world";
import { WEATHER } from "@/lib/hybrid/sim/sensors";
import { costOf } from "@/lib/hybrid/sim/costs";
import { caption, drawVideo } from "./hybridSimVideo";

// The hybrid engine running live on a SIMULATED lot: the real occupancy
// engine, PTZ scheduler, tag registry and navigator (src/lib/hybrid) fed by
// simulated sensors. Every number on this page is simulated, not measured.

const STATE_COLOR = {
  "verified-available": "#22c55e", "likely-available": "#86efac",
  "verified-occupied": "#ef4444", "likely-occupied": "#fca5a5",
  assigned: "#f59e0b", unknown: "#525252",
};
const STATE_LABEL = {
  "verified-available": "Verified free", "likely-available": "Likely free", "verified-occupied": "Verified taken",
  "likely-occupied": "Likely taken", assigned: "Temporarily assigned", unknown: "Unknown",
};
const SIZES = [100, 250, 500, 1000];
const pct = (v, d = 1) => (v == null || !Number.isFinite(v) ? "–" : `${(v * 100).toFixed(d)}%`);
const num = (v, d = 0) => (v == null || !Number.isFinite(v) ? "–" : v.toFixed(d));
const money = (v) => `$${Math.round(v).toLocaleString("en-US")}`;
const clock = (t) => `${String(Math.floor(t / 3600)).padStart(2, "0")}:${String(Math.floor((t % 3600) / 60)).padStart(2, "0")}`;

function Field({ label, children }) {
  return <label className="flex flex-col gap-1 text-xs text-neutral-400">{label}{children}</label>;
}
const sel = "rounded-md border border-neutral-700 bg-neutral-900 px-2 py-1.5 text-sm text-white";

function Stat({ label, value, hint }) {
  return (
    <div className="rounded-lg bg-white/[0.04] px-3 py-2 ring-1 ring-white/5" title={hint}>
      <div className="text-[11px] text-neutral-400">{label}</div>
      <div className="text-lg font-semibold tabular-nums text-white">{value}</div>
    </div>
  );
}

const EVENT_TEXT = {
  entry: (e) => `Car in at ${e.gate}: ${e.tag ? `tag ${e.tag}` : e.missed ? "gate missed it (no tag)" : "no gate camera"}`,
  exit: (e) => `Car out${e.tag ? ` (tag ${e.tag})` : ""}`,
  parked: (e) => `Parked${e.tag ? ` · ${e.tag}` : ""}`,
  guided: (e) => `App driver sent to a space${e.p != null ? ` (${pct(e.p, 0)} likely free on arrival)` : ""}`,
  "zone-guidance": () => "No space sure enough: zone-level guidance",
  reroute: () => "Recommended space taken: rerouted",
  "space-taken-on-arrival": () => "Recommended space was taken on arrival",
  moving: () => "A parked car moved to another space",
  "turned-away": () => "Driver turned away: lot looked full",
  "camera-failed": (e) => `Camera ${e.cam} failed`,
  conflict: (e) => `Conflicting reading at ${e.spaceId} (${e.source} said ${e.said}): verification requested`,
  "exit-released": (e) => `Exit matched (score ${e.score}): ${e.spaceId || "unlocated tag"} released, tag deleted`,
  "exit-unmatched": (e) => `Exit with no clear match (${e.candidates} candidates): nothing released`,
  "space-change": (e) => `Tag ${e.tag} moved ${e.from} → ${e.to}`,
  "exit-resolved-later": (e) => `Earlier unmatched exit resolved: ${e.spaceId || "tag"} released`,
  "tracked-park": (e) => `Tag ${e.tag} followed into ${e.spaceId} and confirmed (${pct(e.conf, 0)} sure); camera released`,
  "track-lost": (e) => `Lost ${e.tag} (${e.why}): queued, likely spaces predicted`,
  "track-reacquired": (e) => `Lost ${e.tag} found parked in ${e.space}`,
  "track-reacquired-moving": (e) => `Lost ${e.tag} spotted driving: followed again`,
  handoff: (e) => `${e.tag} handed from ${e.from} to ${e.to}`,
  "track-id-recovered": (e) => `Identity swap fixed: the car in ${e.space} is ${e.tag}, not ${e.was}`,
  "track-low-id": (e) => `${e.tag} stopped in ${e.space}, identity unsure (${pct(e.posterior, 0)}): kept in the queue`,
  "track-gave-up": (e) => `Stopped looking for ${e.tag}; periodic checks and the exit camera take over`,
  "track-departed": (e) => `${e.tag} left: its data deleted`,
  "track-confirmed": () => null,
  reconcile: (e) => `Gate count reconcile: ${e.inside} inside vs ${e.expected} believed (gap ${e.gap})`,
};

// ?video=1: one 1280x720 canvas, stepped frame by frame from outside
// (window.__video.next()) so a script can record it. Options: n, config,
// scenario, apm (cars/min), ptz, seed, skip (seconds before recording), sub
// (frames per simulated second), title.
function VideoMode() {
  const ref = useRef(null);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const num = (k, d) => (q.get(k) != null ? Number(q.get(k)) : d);
    const config = q.get("config") || "H", n = num("n", 250), apm = num("apm", 5), ptz = num("ptz", 4);
    const w = createWorld({ n, config, scenario: q.get("scenario") || "steady", arrivalsPerMin: apm, adoption: num("adoption", 0.25), seed: num("seed", 1), parkLeg: true, lanes: true, durationSec: 6 * 3600, ptz: { count: ptz || null } });
    w.step(num("skip", 1200));
    const K = Math.max(1, num("sub", 3));
    const cv = ref.current;
    cv.width = 1280; cv.height = 720;
    const g = cv.getContext("2d");
    const title = q.get("title") || "SmartPark: event-driven PTZ tracking";
    const sub = `${CONFIGS[config].label} · ${n} spaces · ${apm} cars/min · ${w.cams.ptz.length} PTZ cameras`;
    let cur = w.snapshot(), prev = null, k = 0, seenAt = cur.t;
    const captions = [], flashes = [];
    const draw = (f) => drawVideo(g, 1280, 720, { lot: w.lot, prev, cur, f, captions, title, sub, flashes });
    draw(1);
    window.__video = {
      next() {
        if (k === 0) {
          prev = cur; w.step(1); cur = w.snapshot();
          for (const e of [...cur.events, ...cur.engineEvents, ...(cur.trackLog || [])]) {
            if (!(e.at > seenAt)) continue;
            const c = caption(e);
            if (!c) continue;
            captions.unshift({ ...c, at: e.at });
            flashes.push({ tag: c.tag, space: c.space, until: e.at + 4 });
          }
          captions.length = Math.min(captions.length, 12);
          while (flashes.length > 40) flashes.shift();
          seenAt = cur.t;
        }
        k = (k + 1) % K;
        draw(k === 0 ? 1 : k / K);
        return cur.t;
      },
      frame: (type = "image/jpeg", quality = 0.9) => cv.toDataURL(type, quality),
    };
  }, []);
  return <canvas ref={ref} style={{ width: 1280, height: 720, display: "block", background: "#0b111b" }} />;
}

export default function HybridSimPage() {
  const video = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("video");
  return video ? <VideoMode /> : <HybridSim />;
}

function HybridSim() {
  const [cfg, setCfg] = useState({ n: 250, config: "E", scenario: "steady", arrivalsPerMin: 3, weather: "clear", adoption: 0.25, ptzCount: 3, ptzHeight: 10, lightOnly: true, panSpeed: 100, res: "4k", fixedHeight: 20, policy: "mixed", seed: 1 });
  const [speed, setSpeed] = useState(2); // sim seconds per frame
  const [running, setRunning] = useState(true);
  const [layer, setLayer] = useState("state"); // state | priority | truth
  const [showConflicts, setShowConflicts] = useState(false);
  const [snap, setSnap] = useState(null);
  const [runId, setRunId] = useState(0);
  const canvasRef = useRef(null);
  const worldRef = useRef(null);
  const set = (k, v) => setCfg((c) => ({ ...c, [k]: v }));

  const world = useMemo(() => {
    const w = createWorld({
      n: cfg.n, config: cfg.config, scenario: cfg.scenario, weather: cfg.weather, adoption: cfg.adoption, seed: cfg.seed,
      arrivalsPerMin: cfg.arrivalsPerMin, parkLeg: true, durationSec: cfg.scenario === "steady" ? 7200 : 3 * 3600,
      ptz: { count: cfg.ptzCount || null, height: cfg.ptzHeight, ...(cfg.lightOnly ? { mounts: ["light"] } : {}), panSpeed: cfg.panSpeed, res: cfg.res, policy: cfg.policy },
      fixed: { height: cfg.fixedHeight, res: cfg.res },
    });
    return w;
  }, [cfg, runId]); // eslint-disable-line react-hooks/exhaustive-deps
  worldRef.current = world;

  const cost = useMemo(() => costOf({ fixed: world.cams.fixed, ptz: world.cams.ptz, gates: CONFIGS[cfg.config].gates ? world.lot.gates.length : 0, res: { fixed: cfg.res, ptz: cfg.res } }), [world]); // eslint-disable-line react-hooks/exhaustive-deps
  const blind = useMemo(() => new Set(world.blind()), [world]);

  // the clock: step the world, snapshot ~6 times a second
  useEffect(() => {
    let raf = 0, last = 0, gone = false;
    const tick = (ts) => {
      if (gone) return;
      const w = worldRef.current;
      if (running && w.now < w.params.durationSec) w.step(speed);
      if (ts - last > 160 || !running) { last = ts; setSnap(w.snapshot()); }
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => { gone = true; cancelAnimationFrame(raf); };
  }, [running, speed, world]);

  // draw
  useEffect(() => {
    const cv = canvasRef.current;
    if (!cv || !snap) return;
    const lot = world.lot, pad = 40;
    const maxH = Math.max(320, window.innerHeight * 0.72);
    const cssW = cv.clientWidth, sc = Math.min(cssW / (lot.W + 2 * pad), maxH / (lot.H + 2 * pad)), cssH = (lot.H + 2 * pad) * sc;
    const ox = (cssW / sc - (lot.W + 2 * pad)) / 2; // centred across
    const dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(cssW * dpr) || cv.height !== Math.round(cssH * dpr)) { cv.width = Math.round(cssW * dpr); cv.height = Math.round(cssH * dpr); cv.style.height = `${cssH}px`; }
    const g = cv.getContext("2d");
    g.setTransform(1, 0, 0, 1, 0, 0); g.fillStyle = "#0b111b"; g.fillRect(0, 0, cv.width, cv.height);
    g.setTransform(dpr * sc, 0, 0, dpr * sc, dpr * sc * (pad + ox), dpr * sc * pad);
    g.fillStyle = "#1f2937"; g.fillRect(0, 0, lot.W, lot.H);
    for (const d of lot.dests) { g.fillStyle = "#334155"; const horiz = Math.abs(d.y - lot.H / 2) > Math.abs(d.x - lot.W / 2) * (lot.H / lot.W); if (horiz) g.fillRect(d.x - d.w / 2, d.y - 10, d.w, 20); else g.fillRect(d.x - 10, d.y - d.w / 2, 20, d.w); }
    const wmax = snap.weights ? Math.max(1e-9, ...snap.weights) : 1;
    lot.spaces.forEach((s, i) => {
      const v = snap.spaces[i];
      let col;
      if (layer === "priority" && snap.weights) { const a = Math.min(1, snap.weights[i] / wmax); col = `rgba(250,204,21,${0.12 + 0.88 * a})`; }
      else if (layer === "truth") col = v.occ ? "#ef4444" : "#22c55e";
      else col = STATE_COLOR[v.state] || "#525252";
      g.fillStyle = col;
      g.fillRect(s.x - 1.2, s.y - 2.6, 2.4, 5.2);
      const said = v.state.endsWith("available") ? false : v.state.endsWith("occupied") ? true : null;
      if (layer === "state" && said != null && said !== v.occ) { g.strokeStyle = "#ffffff"; g.lineWidth = 0.6; g.strokeRect(s.x - 1.2, s.y - 2.6, 2.4, 5.2); }
      if (blind.has(s.id)) { g.strokeStyle = "#a855f7"; g.lineWidth = 0.4; g.beginPath(); g.moveTo(s.x - 1.2, s.y - 2.6); g.lineTo(s.x + 1.2, s.y + 2.6); g.stroke(); }
    });
    // PTZ views: the wedge it is looking along and the spaces in that view
    for (const c of snap.cams) {
      if (c.plan && !c.failed) {
        const a = (c.plan.pan * Math.PI) / 180, h = (c.plan.hf * Math.PI) / 360, r = Math.max(lot.W, lot.H) * 0.6;
        g.fillStyle = "rgba(56,189,248,0.10)"; g.beginPath(); g.moveTo(c.x, c.y); g.arc(c.x, c.y, r, a - h, a + h); g.closePath(); g.fill();
        g.strokeStyle = "rgba(56,189,248,0.8)"; g.lineWidth = 0.35;
        for (const i of c.plan.spaces) { const s = lot.spaces[i]; g.strokeRect(s.x - 1.35, s.y - 2.75, 2.7, 5.5); }
      }
      g.fillStyle = c.failed ? "#6b7280" : "#38bdf8"; g.beginPath(); g.arc(c.x, c.y, 2.2, 0, 7); g.fill();
    }
    for (const c of snap.fixed) {
      const a = (c.aim * Math.PI) / 180, h = (c.hfov * Math.PI) / 360;
      g.strokeStyle = c.failed ? "rgba(107,114,128,0.5)" : "rgba(244,114,182,0.35)"; g.lineWidth = 0.4;
      g.beginPath(); g.moveTo(c.x, c.y); g.arc(c.x, c.y, 25, a - h, a + h); g.closePath(); g.stroke();
      g.fillStyle = c.failed ? "#6b7280" : "#f472b6"; g.fillRect(c.x - 1.3, c.y - 1.3, 2.6, 2.6);
    }
    // active tracking: which camera follows which car; a lost car's likely spaces
    for (const tk of snap.tracks || []) {
      if (tk.cam) { const c = snap.cams.find((k) => k.id === tk.cam); if (c) { g.strokeStyle = "rgba(251,146,60,0.9)"; g.lineWidth = 0.5; g.beginPath(); g.moveTo(c.x, c.y); g.lineTo(tk.x, tk.y); g.stroke(); } }
      if (tk.likely) for (const i of tk.likely) { const s = lot.spaces[i]; g.strokeStyle = "rgba(232,121,249,0.95)"; g.lineWidth = 0.6; g.beginPath(); g.arc(s.x, s.y, 2.2, 0, 7); g.stroke(); }
      if (tk.state === "lost") { g.fillStyle = "#e879f9"; g.beginPath(); g.moveTo(tk.x, tk.y - 2); g.lineTo(tk.x + 2, tk.y + 1.5); g.lineTo(tk.x - 2, tk.y + 1.5); g.closePath(); g.fill(); }
    }
    for (const gt of lot.gates) { g.fillStyle = CONFIGS[cfg.config].gates ? "#facc15" : "#57534e"; g.fillRect(gt.x - 4, gt.y - 2, 8, 4); }
    // moving cars, their routes to the recommended space, and their tags
    g.font = `${10 / sc}px sans-serif`;
    for (const m of snap.moving) {
      if (m.target) { g.strokeStyle = "rgba(255,255,255,0.35)"; g.lineWidth = 0.4; g.setLineDash([1.5, 1.5]); g.beginPath(); g.moveTo(m.x, m.y); g.lineTo(m.target.x, m.target.y); g.stroke(); g.setLineDash([]); }
      g.fillStyle = m.leaving ? "#fb923c" : m.isApp ? "#a78bfa" : "#e5e7eb";
      g.beginPath(); g.arc(m.x, m.y, 1.4, 0, 7); g.fill();
      if (m.tag && sc > 1.5) { g.fillStyle = "#cbd5e1"; g.fillText(m.tag, m.x + 2, m.y - 1.5); }
    }
  }, [snap, layer, blind, world, cfg.config]);

  const r = snap?.results;
  const o = r?.occupancy, nav = r?.navigation, reid = r?.reid;
  const counts = useMemo(() => {
    const m = {};
    for (const s of snap?.spaces || []) m[s.state] = (m[s.state] || 0) + 1;
    return m;
  }, [snap]);
  const trk = useMemo(() => {
    const c = { tracking: 0, confirming: 0, pending: 0, lost: 0 };
    for (const t of snap?.tracks || []) c[t.state] = (c[t.state] || 0) + 1;
    return c;
  }, [snap]);
  const T = r?.tracking, U = r?.utilization;
  const events = [...(snap?.events || []).filter((e) => e.type !== "parked"), ...(snap?.engineEvents || []).filter((e) => showConflicts || e.type !== "conflict"), ...(snap?.trackLog || [])].sort((a, b) => b.at - a.at).slice(0, 24);

  return (
    <div className="min-h-screen bg-[#0b111b] text-neutral-100">
      <header className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
        <Link to="/" className="flex items-center gap-1.5 rounded-md px-2 py-1 text-sm ring-1 ring-white/10 hover:bg-white/5"><ArrowLeft className="h-4 w-4" /> SmartPark</Link>
        <h1 className="text-base font-semibold">Hybrid engine simulator</h1>
        <span className="rounded bg-fuchsia-500/20 px-2 py-0.5 text-[11px] font-semibold text-fuchsia-200 ring-1 ring-fuchsia-400/40">SIMULATED: not measured on a real lot</span>
      </header>
      <div className="grid gap-4 p-4 lg:grid-cols-[1fr_380px]">
        <section className="min-w-0 space-y-3">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <button type="button" onClick={() => setRunning((x) => !x)} className="flex items-center gap-1.5 rounded-md bg-brand-500 px-3 py-1.5 font-semibold text-white">{running ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}{running ? "Pause" : "Run"}</button>
            <button type="button" onClick={() => setRunId((x) => x + 1)} className="flex items-center gap-1.5 rounded-md px-3 py-1.5 ring-1 ring-white/15 hover:bg-white/5"><RotateCcw className="h-4 w-4" /> Restart</button>
            <span className="tabular-nums text-neutral-300">Sim time {clock(snap?.t || 0)} / {clock(world.params.durationSec)}</span>
            <label className="flex items-center gap-2 text-xs text-neutral-400">Speed <input type="range" min={1} max={60} value={speed} onChange={(e) => setSpeed(Number(e.target.value))} /> {speed} s per frame</label>
            <span className="ml-auto flex gap-1">
              {[["state", "Engine belief"], ["priority", "PTZ priority heatmap"], ["truth", "Truth"]].map(([k, l]) => (
                <button key={k} type="button" onClick={() => setLayer(k)} className={`rounded-md px-2 py-1 text-xs ring-1 ${layer === k ? "bg-white/10 ring-white/30" : "ring-white/10"}`}>{l}</button>
              ))}
            </span>
          </div>
          <canvas ref={canvasRef} className="w-full rounded-lg ring-1 ring-white/10" role="img" aria-label="Simulated parking lot: spaces coloured by the engine's belief, cameras, moving cars" />
          <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-neutral-300">
            {Object.entries(STATE_LABEL).map(([k, l]) => <span key={k} className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm" style={{ background: STATE_COLOR[k] }} />{l} {counts[k] || 0}</span>)}
            <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-sm ring-1 ring-white" />Belief ≠ truth</span>
            <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-full bg-sky-400" />PTZ (view wedge)</span>
            <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 bg-pink-400" />Fixed camera</span>
            <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 bg-yellow-400" />Gate</span>
            <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-full bg-violet-400" />App driver (dashed: route)</span>
            <span className="flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-full bg-orange-400" />Leaving</span>
            <span className="flex items-center gap-1"><span className="text-purple-400">╱</span>PTZ blind spot ({blind.size})</span>
            {CONFIGS[cfg.config].track && <>
              <span className="flex items-center gap-1"><span className="inline-block h-0.5 w-3 bg-orange-400" />Camera following a car</span>
              <span className="flex items-center gap-1"><span className="text-fuchsia-400">▲</span>Lost car (last seen) <span className="text-fuchsia-400">○</span> its likely spaces</span>
            </>}
          </div>
          <div className="rounded-lg bg-white/[0.03] p-3 ring-1 ring-white/5">
            <h2 className="mb-2 flex items-center gap-3 text-sm font-semibold">Events <label className="flex items-center gap-1 text-xs font-normal text-neutral-400"><input type="checkbox" checked={showConflicts} onChange={(e) => setShowConflicts(e.target.checked)} /> show conflicting readings</label></h2>
            <ul className="max-h-64 space-y-0.5 overflow-auto text-xs text-neutral-300">
              {events.filter((e) => e.type !== "track-confirmed").map((e, i) => <li key={`${e.at}-${i}`}><span className="tabular-nums text-neutral-500">{clock(e.at)}</span> {(EVENT_TEXT[e.type] || ((x) => x.type))(e)}</li>)}
            </ul>
          </div>
        </section>
        <aside className="space-y-4">
          <div className="grid grid-cols-2 gap-2 rounded-lg bg-white/[0.03] p-3 ring-1 ring-white/5">
            <Field label="Lot size"><select className={sel} value={cfg.n} onChange={(e) => set("n", Number(e.target.value))}>{SIZES.map((n) => <option key={n} value={n}>{n} spaces</option>)}</select></Field>
            <Field label="Configuration"><select className={sel} value={cfg.config} onChange={(e) => set("config", e.target.value)}>{Object.entries(CONFIGS).map(([k, c]) => <option key={k} value={k}>{k}: {c.label}</option>)}</select></Field>
            <Field label="Traffic"><select className={sel} value={cfg.scenario} onChange={(e) => set("scenario", e.target.value)}>{Object.entries(SCENARIOS).map(([k, s]) => <option key={k} value={k}>{s.label}</option>)}</select></Field>
            {cfg.scenario === "steady" && <Field label={`Arrivals ${cfg.arrivalsPerMin}/min`}><input type="range" min={1} max={30} value={cfg.arrivalsPerMin} onChange={(e) => set("arrivalsPerMin", Number(e.target.value))} /></Field>}
            {CONFIGS[cfg.config].ptz && !CONFIGS[cfg.config].periodic && <Field label="PTZ scheduling"><select className={sel} value={cfg.policy} onChange={(e) => set("policy", e.target.value)}><option value="mixed">Tour + priority (mixed)</option><option value="priority">Priority only</option><option value="periodic">Tour only</option></select></Field>}
            <Field label="Weather / light"><select className={sel} value={cfg.weather} onChange={(e) => set("weather", e.target.value)}>{Object.keys(WEATHER).map((k) => <option key={k} value={k}>{k}</option>)}</select></Field>
            <Field label={`App adoption ${Math.round(cfg.adoption * 100)}%`}><input type="range" min={0} max={1} step={0.05} value={cfg.adoption} onChange={(e) => set("adoption", Number(e.target.value))} /></Field>
            <Field label="Resolution"><select className={sel} value={cfg.res} onChange={(e) => set("res", e.target.value)}><option value="4k">4K</option><option value="8k">8K</option></select></Field>
            {CONFIGS[cfg.config].ptz && <>
              <Field label={`PTZ cameras ${cfg.ptzCount || `auto (${world.cams.ptz.length})`}`}><input type="range" min={0} max={20} value={cfg.ptzCount} onChange={(e) => set("ptzCount", Number(e.target.value))} /></Field>
              <Field label={`PTZ height ${cfg.ptzHeight} m (new poles${cfg.lightOnly ? ", unused" : ""})`}><input type="range" min={8} max={40} value={cfg.ptzHeight} onChange={(e) => set("ptzHeight", Number(e.target.value))} /></Field>
              <Field label="Mount on existing light poles only (10 m, no new poles)"><input type="checkbox" checked={cfg.lightOnly} onChange={(e) => set("lightOnly", e.target.checked)} /></Field>
              <Field label={`Pan speed ${cfg.panSpeed}°/s`}><input type="range" min={20} max={300} step={10} value={cfg.panSpeed} onChange={(e) => set("panSpeed", Number(e.target.value))} /></Field>
            </>}
            {CONFIGS[cfg.config].fixed && <Field label={`Fixed camera height ${cfg.fixedHeight} m`}><input type="range" min={6} max={40} value={cfg.fixedHeight} onChange={(e) => set("fixedHeight", Number(e.target.value))} /></Field>}
            <Field label="Seed"><input type="number" className={sel} value={cfg.seed} min={1} onChange={(e) => set("seed", Math.max(1, Number(e.target.value) || 1))} /></Field>
          </div>
          <div className="space-y-2">
            <h2 className="text-sm font-semibold">Occupancy (so far, after warm-up)</h2>
            <div className="grid grid-cols-2 gap-2">
              <Stat label="Accuracy (unknown = wrong)" value={pct(o?.accuracy)} />
              <Stat label="Taken spaces right" value={pct(o?.occupiedCorrect)} />
              <Stat label="Free spaces right" value={pct(o?.availableCorrect)} />
              <Stat label="Shown as unknown" value={pct(o?.unknownShare)} />
              <Stat label="Shown free but taken" value={pct(o?.falseAvailable, 2)} hint="Of spaces the engine labels available, the share actually taken" />
              <Stat label="Verified (looked at < 3 min)" value={pct(o?.verifiedShare, 0)} />
            </div>
            <h2 className="pt-1 text-sm font-semibold">Navigation (app drivers)</h2>
            <div className="grid grid-cols-2 gap-2">
              <Stat label="Given a space" value={pct(nav?.guidedShare, 0)} />
              <Stat label="Space still free on arrival" value={pct(nav?.availableOnArrival)} />
              <Stat label="Sent to a taken space" value={pct(nav?.directedToOccupied, 2)} />
              <Stat label="Zone-level guidance" value={pct(nav?.zoneGuidance, 0)} />
              <Stat label="Search time, app (s)" value={num(nav?.searchApp)} />
              <Stat label="Search time, others (s)" value={num(nav?.searchOther)} />
            </div>
            {T && <>
              <h2 className="pt-1 text-sm font-semibold">Active tracking</h2>
              <p className="text-xs text-neutral-400">Now: {trk.tracking || 0} followed · {trk.confirming || 0} confirming · {trk.pending || 0} waiting for a camera · {trk.lost || 0} lost (searching)</p>
              <div className="grid grid-cols-2 gap-2">
                <Stat label="Followed in and confirmed" value={pct(T.completion, 0)} hint="Gate arrivals followed to their space and confirmed there (right space and right car)" />
                <Stat label="Confirmations correct" value={pct(T.confirmCorrect)} />
                <Stat label="Parked → confirmed (s)" value={num(T.confirmDelayMean)} />
                <Stat label="Lost on the way" value={pct(T.lostShare, 0)} />
                <Stat label="Lost cars found again" value={pct(T.reacquired, 0)} />
                <Stat label="Most waiting at once" value={num(T.maxPending)} />
              </div>
            </>}
            {U && <p className="text-xs text-neutral-400">PTZ time: following {pct(U.tracking, 0)} · searching/confirming {pct(U.searchConfirm, 0)} · verifying {pct(U.verifying, 0)} · idle {pct(U.idle, 0)}</p>}
            {reid && <>
              <h2 className="pt-1 text-sm font-semibold">Re-identification (tags)</h2>
              <div className="grid grid-cols-2 gap-2">
                <Stat label="Exits matched with confidence" value={pct(reid.sureShare, 0)} />
                <Stat label="Of those, correct" value={pct(reid.sureCorrect)} />
                <Stat label="Wrong space released" value={pct(reid.wrongRelease, 2)} hint="Of seen exits, a confident match to the wrong car" />
                <Stat label="Parked-car links correct" value={pct(reid.linkCorrect)} />
              </div>
            </>}
            {r?.latency && <p className="text-xs text-neutral-400">Change detected within: median {num(r.latency.p50)} s, 95th percentile {num(r.latency.p95)} s; within 5 s: {pct(r.latency.under5s, 0)}.</p>}
          </div>
          <div className="rounded-lg bg-white/[0.03] p-3 ring-1 ring-white/5">
            <h2 className="text-sm font-semibold">Hardware cost (placeholder prices, not quotes)</h2>
            <table className="mt-2 w-full text-xs">
              <tbody>
                {cost.lines.map((l) => <tr key={l.what}><td className="py-0.5 pr-2 text-neutral-300">{l.what}</td><td className="text-right tabular-nums">{l.n} × {money(l.unit)}</td></tr>)}
                <tr className="border-t border-white/10 font-semibold"><td className="pt-1">Up-front</td><td className="pt-1 text-right tabular-nums">{money(cost.capex)}</td></tr>
                <tr><td>Per year</td><td className="text-right tabular-nums">{money(cost.perYear)}</td></tr>
                <tr><td>5-year total</td><td className="text-right tabular-nums">{money(cost.tco)}</td></tr>
                <tr><td>Per space, 5 years</td><td className="text-right tabular-nums">{money(cost.tco / world.lot.n)}</td></tr>
              </tbody>
            </table>
          </div>
          <p className="text-[11px] leading-relaxed text-neutral-500">The engine, PTZ scheduler, tags and navigator are the same code the app uses. Cars, cameras, occlusion, weather, GPS and detector errors are simulated models; results here are not field measurements.</p>
        </aside>
      </div>
    </div>
  );
}
