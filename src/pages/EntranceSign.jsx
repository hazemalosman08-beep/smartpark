import React, { Suspense, lazy, useEffect, useMemo, useRef, useState } from "react";
import { createWorld, DEFAULT_PARAMS } from "@/lib/hybrid/sim/world";
import { createSignHold, signGroups, signLines } from "@/lib/hybrid/sign";
import { appStatuses, simLotToApp } from "@/lib/hybrid/sim/appLot";

const Guide3D = lazy(() => import("@/components/SmartPark/Guide3D"));

// Entrance sign (screen / kiosk or LED board). Built to be read in about a
// second while rolling past: at most 4 lines, one arrow and one number each.
// ?demo=1 (default): fed by the simulator (3 PTZ cameras on the lot's light
// poles + entrance/exit cameras), clearly marked SIMULATED.
// ?style=screen|led|map|app (map: the lot drawn in 3D as the driver faces it, open areas lit;
//   app: the app's own 3D lot view, same look drivers see on their phones, without a personal route)  ?n=250  ?speed=5 (simulated seconds per real second)  ?scenario=peak

const q = () => new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);

function useDemoSign({ n, scenario, speed }) {
  const world = useMemo(() => createWorld({
    n, config: "E", scenario, adoption: 0.25, seed: 7, parkLeg: true,
    ptz: { ...DEFAULT_PARAMS.ptz, count: Math.max(1, Math.round((3 * n) / 250)), height: 10, mounts: ["light"] },
  }), [n, scenario]);
  const { groups, into } = useMemo(() => {
    const gate = world.lot.gates[0];
    const cx = world.lot.spaces.reduce((a, s) => a + s.x, 0) / world.lot.spaces.length;
    const cy = world.lot.spaces.reduce((a, s) => a + s.y, 0) / world.lot.spaces.length;
    const d = Math.hypot(cx - gate.x, cy - gate.y) || 1;
    const dir = { x: (cx - gate.x) / d, y: (cy - gate.y) / d };
    return { groups: signGroups(world.lot.zones, gate, dir), into: dir };
  }, [world]);
  const hold = useMemo(() => createSignHold(5), [world]);
  const [lines, setLines] = useState(null);
  useEffect(() => {
    // skip the warm-up so the board starts from a settled lot
    world.step(world.params.warmupSec);
    let gone = false, last = performance.now();
    const id = setInterval(() => {
      if (gone) return;
      const t = performance.now(), dt = Math.max(1, Math.round(((t - last) / 1000) * speed));
      last = t;
      if (world.now < world.params.durationSec) world.step(dt);
      const raw = signLines(world.engine.zoneSummary(world.now), groups, { inside: world.engine.inside });
      setLines({ ...hold(raw, world.now), clock: world.now });
    }, 250);
    return () => { gone = true; clearInterval(id); };
  }, [world, groups, hold, speed]);
  return { lines, world, groups, into };
}

const hhmm = (sec) => { const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60); return `${String(8 + h).padStart(2, "0")}:${String(m).padStart(2, "0")}`; };

function ScreenSign({ lines, demo }) {
  return (
    <div className="min-h-screen w-full bg-[#0a0f18] text-white flex flex-col" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      <div className="flex items-baseline justify-between px-[4vw] pt-[3vh]">
        <div className="text-[5vh] font-extrabold tracking-wide">FREE SPACES</div>
        <div className={`text-[5vh] font-extrabold tabular-nums ${lines.full ? "text-red-400" : "text-emerald-300"}`}>{lines.full ? "LOT FULL" : lines.total}</div>
      </div>
      <div className="flex-1 flex flex-col justify-center gap-[2vh] px-[4vw] py-[2vh]">
        {lines.rows.map((r) => (
          <div key={r.id} className={`flex items-center rounded-[2vh] px-[3vw] py-[1.5vh] ${r.full ? "bg-red-950/60" : "bg-emerald-950/50"}`}>
            <div className="w-[14vh] text-[13vh] leading-none font-black text-center" aria-hidden>{r.arrow}</div>
            <div className="flex-1 text-[8vh] font-extrabold leading-none pl-[2vw] whitespace-nowrap">{r.label}</div>
            <div className={`text-[12vh] font-black leading-none tabular-nums ${r.full ? "text-red-400" : "text-emerald-300"}`}>{r.full ? "FULL" : r.forYou}</div>
          </div>
        ))}
      </div>
      {demo && <div className="px-[4vw] pb-[2vh] text-[1.8vh] text-white/50">SIMULATED DATA (demo) · {hhmm(lines.clock)} · {lines.driving} cars driving in are already taken off the numbers</div>}
    </div>
  );
}

function LedSign({ lines, demo }) {
  const amber = "#ffb000", red = "#ff3b30", green = "#37ff6b";
  const glow = (c) => ({ color: c, textShadow: `0 0 0.6vh ${c}, 0 0 1.6vh ${c}` });
  return (
    <div className="min-h-screen w-full bg-black flex items-center justify-center">
      <div className="relative w-[96vw] max-w-[180vh] aspect-[16/7] bg-[#050505] rounded-[1vh] border-[1.2vh] border-[#1d1d1d] overflow-hidden"
        style={{ fontFamily: "'Courier New', ui-monospace, monospace", fontWeight: 900 }}>
        <div className="absolute inset-0 pointer-events-none" style={{ backgroundImage: "radial-gradient(rgba(0,0,0,0.55) 32%, transparent 34%)", backgroundSize: "0.9vh 0.9vh" }} />
        <div className="relative h-full flex flex-col justify-center px-[3%] py-[2%] gap-[1.5%]">
          <div className="flex justify-between text-[6.5vh] leading-none" style={glow(amber)}>
            <span>FREE</span><span>{lines.full ? <span style={glow(red)}>FULL</span> : lines.total}</span>
          </div>
          {lines.rows.map((r) => (
            <div key={r.id} className="flex justify-between text-[7.5vh] leading-none">
              <span style={glow(amber)}>{r.arrow} {r.label.toUpperCase()}</span>
              <span style={glow(r.full ? red : green)}>{r.full ? "FULL" : String(r.forYou).padStart(3, " ")}</span>
            </div>
          ))}
        </div>
      </div>
      {demo && <div className="fixed bottom-[1.5vh] left-0 right-0 text-center text-[1.6vh] text-white/40">SIMULATED DATA (demo) · {hhmm(lines.clock)}</div>}
    </div>
  );
}

// The lot in 3D as the driver sees it from the entrance: each area's spaces lit
// green (several free), amber (a few) or red (full), one big number per area.
function MapSign({ lines, world, groups, into, demo }) {
  const ref = useRef(null);
  const [size, setSize] = useState({ w: window.innerWidth, h: window.innerHeight });
  useEffect(() => { const on = () => setSize({ w: window.innerWidth, h: window.innerHeight }); window.addEventListener("resize", on); return () => window.removeEventListener("resize", on); }, []);
  const geo = useMemo(() => {
    const gate = world.lot.gates[0];
    const uv = (x, y) => ({ u: (x - gate.x) * -into.y + (y - gate.y) * into.x, v: (x - gate.x) * into.x + (y - gate.y) * into.y });
    const zoneGroup = new Map();
    for (const g of groups) for (const id of g.zoneIds) zoneGroup.set(id, g.id);
    const spaces = world.lot.spaces.map((s) => ({ ...uv(s.x, s.y), id: s.id, g: zoneGroup.get(s.zone) }));
    const us = spaces.map((s) => s.u), vs = spaces.map((s) => s.v);
    return { spaces, uMin: Math.min(...us) - 4, uMax: Math.max(...us) + 4, vMax: Math.max(...vs) + 4, centres: groups.map((g) => ({ id: g.id, ...uv(g.x, g.y) })) };
  }, [world, groups, into]);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const dpr = window.devicePixelRatio || 1, W = size.w, H = size.h;
    cv.width = W * dpr; cv.height = H * dpr;
    const g = cv.getContext("2d"); g.setTransform(dpr, 0, 0, dpr, 0, 0);
    g.fillStyle = "#070b12"; g.fillRect(0, 0, W, H);
    // perspective: camera behind and above the entrance, looking into the lot
    const top = H * 0.2, bottom = H * 0.86, span = Math.max(geo.uMax, -geo.uMin);
    const v0 = geo.vMax * 0.9, camH = 1;
    const sy = (v) => top + (bottom - top) * ((camH / (v + v0) - camH / (geo.vMax + v0)) / (camH / v0 - camH / (geo.vMax + v0)));
    const scaleAt = (v) => (W * 0.46) / span * (v0 + span * 0.15) / (v + v0);
    const P = (u, v) => ({ x: W / 2 + u * scaleAt(v), y: sy(v) });
    const state = new Map(lines.rows.map((r) => [r.id, r]));
    const col = (r) => (!r || r.full ? "#ef4444" : r.forYou <= 5 ? "#f59e0b" : "#22c55e");
    // ground
    const c1 = P(geo.uMin, 0), c2 = P(geo.uMax, 0), c3 = P(geo.uMax, geo.vMax), c4 = P(geo.uMin, geo.vMax);
    g.fillStyle = "#111827"; g.beginPath(); g.moveTo(c1.x, c1.y); g.lineTo(c2.x, c2.y); g.lineTo(c3.x, c3.y); g.lineTo(c4.x, c4.y); g.closePath(); g.fill();
    // spaces, far first; drawn as small tilted blocks lit by their area's colour
    const sorted = [...geo.spaces].sort((a, b) => b.v - a.v);
    const now = world.now;
    for (const s of sorted) {
      const r = state.get(s.g), st = world.engine.stateOf(s.id, now);
      const free = st === "verified-available" || st === "likely-available";
      const hw = 1.2, hd = 2.4;
      const q = [P(s.u - hw, s.v - hd), P(s.u + hw, s.v - hd), P(s.u + hw, s.v + hd), P(s.u - hw, s.v + hd)];
      // only a free space is lit, in its area's colour; taken and unsure spaces stay dark
      g.fillStyle = free && r && !r.full ? col(r) : st === "unknown" ? "#2b3446" : "#1e2533";
      g.beginPath(); q.forEach((p, i) => (i ? g.lineTo(p.x, p.y) : g.moveTo(p.x, p.y))); g.closePath(); g.fill();
    }
    // one bubble per area: arrow, rows, number
    // nearest areas get their spot first; a bubble that would overlap one already placed moves up or sideways
    const placed = [];
    const hit = (b) => placed.some((o) => b.x < o.x + o.w + 8 && o.x < b.x + b.w + 8 && b.y < o.y + o.h + 8 && o.y < b.y + b.h + 8);
    const boxes = [];
    for (const ctr of [...geo.centres].sort((a, b) => a.v - b.v)) {
      const r = state.get(ctr.id); if (!r) continue;
      const p = P(ctr.u, ctr.v), k = Math.max(0.75, Math.min(1.2, scaleAt(ctr.v) / scaleAt(geo.vMax * 0.5)));
      const fs = Math.round(H * 0.058 * k);
      g.font = `700 ${Math.round(fs * 0.36)}px Inter, system-ui, sans-serif`;
      const subW = g.measureText(r.label.toUpperCase()).width;
      g.font = `900 ${fs}px Inter, system-ui, sans-serif`;
      const txt = r.full ? "FULL" : String(r.forYou);
      const w = Math.max(g.measureText(txt).width, subW) + fs * 0.9, h = fs * 1.55;
      let b = { x: p.x - w / 2, y: p.y - h, w, h };
      for (let t = 0; t < 40 && hit(b); t += 1) b = t % 2 ? { ...b, y: b.y - h * 0.25 } : { ...b, x: b.x + (ctr.u >= 0 ? 1 : -1) * w * 0.2 };
      placed.push(b); boxes.push({ b, r, txt, fs, anchor: p });
    }
    for (const { b, r, txt, fs, anchor } of boxes.reverse()) {
      g.strokeStyle = col(r); g.lineWidth = Math.max(2, fs * 0.06);
      if (Math.hypot(anchor.x - (b.x + b.w / 2), anchor.y - (b.y + b.h)) > 4) { g.beginPath(); g.moveTo(b.x + b.w / 2, b.y + b.h); g.lineTo(anchor.x, anchor.y); g.stroke(); }
      g.fillStyle = "rgba(7,11,18,0.9)";
      const p = { x: b.x + b.w / 2 }, tw = b.w, bx = b.x, by = b.y, bh = b.h;
      g.beginPath(); g.roundRect(bx, by, tw, bh, fs * 0.25); g.fill(); g.stroke();
      g.font = `900 ${fs}px Inter, system-ui, sans-serif`;
      g.fillStyle = col(r); g.textAlign = "center"; g.textBaseline = "alphabetic"; g.fillText(txt, p.x, by + fs * 1.0);
      g.font = `700 ${Math.round(fs * 0.36)}px Inter, system-ui, sans-serif`; g.fillStyle = "#e5e7eb"; g.fillText(r.label.toUpperCase(), p.x, by + fs * 1.4);
    }
    // you are here
    const e = P(0, 0);
    g.fillStyle = "#38bdf8"; g.beginPath(); g.moveTo(e.x, e.y - H * 0.05); g.lineTo(e.x - H * 0.03, e.y + H * 0.01); g.lineTo(e.x + H * 0.03, e.y + H * 0.01); g.closePath(); g.fill();
    g.font = `800 ${Math.round(H * 0.028)}px Inter, system-ui, sans-serif`; g.textAlign = "center"; g.fillText("YOU ARE HERE", e.x, e.y + H * 0.055);
  }, [geo, lines, size, world]);
  return (
    <div className="fixed inset-0 bg-[#070b12] text-white" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      <canvas ref={ref} style={{ width: size.w, height: size.h, display: "block" }} />
      <div className="absolute top-[3vh] left-[4vw] right-[4vw] flex items-baseline justify-between">
        <div className="text-[5vh] font-extrabold tracking-wide">FREE SPACES</div>
        <div className={`text-[5vh] font-extrabold tabular-nums ${lines.full ? "text-red-400" : "text-emerald-300"}`}>{lines.full ? "LOT FULL" : lines.total}</div>
      </div>
      {demo && <div className="absolute bottom-[1.5vh] left-[4vw] text-[1.8vh] text-white/50">SIMULATED DATA (demo) · {hhmm(lines.clock)}</div>}
    </div>
  );
}

// The app's own 3D lot (what drivers see on their phones), for everyone at the
// entrance: no personal route, the area counts beside it, and a pointer to the
// app for turn-by-turn directions to one space.
function AppSign({ lines, world, demo }) {
  const appLot = useMemo(() => simLotToApp(world.lot), [world]);
  const ids = useMemo(() => world.lot.spaces.map((x) => x.id), [world]);
  const statuses = useMemo(() => appStatuses(world.engine, ids, world.now), [world, ids, lines]);
  const col = (r) => (r.full ? "text-red-400" : r.forYou <= 5 ? "text-amber-300" : "text-emerald-300");
  return (
    <div className="fixed inset-0 bg-[#0a0f14] text-white flex flex-col lg:flex-row" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      <div className="relative flex-1 min-h-0">
        <Suspense fallback={<div className="flex h-full items-center justify-center text-white/50">Loading map…</div>}>
          <Guide3D lot={appLot} features={null} scene={null} rect={null} statuses={statuses} tracks={[]} guidance={null} theme="dark" mode="bird" />
        </Suspense>
      </div>
      <aside className="lg:w-[34vw] shrink-0 flex flex-col gap-[1.6vh] p-[3vh] bg-[#070b12] border-t lg:border-t-0 lg:border-l border-white/10">
        <div className="flex items-baseline justify-between">
          <div className="text-[4.2vh] font-extrabold tracking-wide">FREE SPACES</div>
          <div className={`text-[5vh] font-black tabular-nums ${lines.full ? "text-red-400" : "text-emerald-300"}`}>{lines.full ? "FULL" : lines.total}</div>
        </div>
        {lines.rows.map((r) => (
          <div key={r.id} className="flex items-center rounded-[1.4vh] bg-white/[0.04] px-[1.6vh] py-[1.2vh]">
            <div className="w-[7vh] text-[6vh] leading-none font-black text-center" aria-hidden>{r.arrow}</div>
            <div className="flex-1 text-[3.4vh] font-bold leading-tight">{r.label}</div>
            <div className={`text-[6vh] font-black leading-none tabular-nums ${col(r)}`}>{r.full ? "FULL" : r.forYou}</div>
          </div>
        ))}
        <div className="mt-auto rounded-[1.4vh] bg-emerald-500/15 ring-1 ring-emerald-400/30 px-[1.8vh] py-[1.4vh] text-[2.4vh] leading-snug">
          <span className="font-bold text-emerald-200">Directions to a free space:</span> open the SmartPark app
        </div>
        <div className="flex gap-[1.6vh] text-[1.7vh] text-white/60">
          <span><span className="inline-block w-[1.4vh] h-[1.4vh] rounded-sm bg-emerald-500/70 align-middle mr-[0.6vh]" />free</span>
          <span><span className="inline-block w-[1.4vh] h-[1.4vh] rounded-sm bg-red-500/80 align-middle mr-[0.6vh]" />taken</span>
          <span><span className="inline-block w-[1.4vh] h-[1.4vh] rounded-sm bg-slate-500 align-middle mr-[0.6vh]" />not checked yet</span>
        </div>
        {demo && <div className="text-[1.6vh] text-white/40">SIMULATED DATA (demo) · {hhmm(lines.clock)}</div>}
      </aside>
    </div>
  );
}

export default function EntranceSign() {
  const p = q();
  const style = ["led", "map", "app"].includes(p.get("style")) ? p.get("style") : "screen";
  const n = Math.max(40, Math.min(1000, Number(p.get("n")) || 250));
  const speed = Math.max(1, Math.min(60, Number(p.get("speed")) || 5));
  const scenario = p.get("scenario") || "peak";
  const { lines, world, groups, into } = useDemoSign({ n, scenario, speed });
  const wake = useRef(null);
  // keep a kiosk screen awake where the browser allows it
  useEffect(() => { navigator.wakeLock?.request("screen").then((l) => { wake.current = l; }).catch(() => {}); return () => wake.current?.release?.(); }, []);
  if (!lines) return <div className="min-h-screen bg-black" />;
  if (style === "app") return <AppSign lines={lines} world={world} demo />;
  if (style === "map") return <MapSign lines={lines} world={world} groups={groups} into={into} demo />;
  return style === "led" ? <LedSign lines={lines} demo /> : <ScreenSign lines={lines} demo />;
}
