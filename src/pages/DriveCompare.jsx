import React, { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { createWorld, DEFAULT_PARAMS } from "@/lib/hybrid/sim/world";
import { signGroups, signLines } from "@/lib/hybrid/sign";
import { appStatuses, simLotToApp } from "@/lib/hybrid/sim/appLot";
import { planArrivals } from "@/lib/hybrid/sim/driveDemo";
import { nextTurn, poseAt, smoothPath, speedProfile, timeAt } from "@/lib/hybrid/sim/driveMotion";

const Guide3D = lazy(() => import("@/components/SmartPark/Guide3D"));

// /drive: one arrival, three drivers side by side. Same simulated lot at the
// same moment: with the SmartPark app (on a phone on the dash), with only the
// entrance screen (a roadside screen at the gate showing the /sign "app" view),
// with nothing (looking around).
// ?view=pov (default: from the driver's seat) or chase (from behind the car)
// ?n=250 ?seed=3 ?t=3600 (simulated seconds after 8:00) ?speed=2 (playback)
// ?capture=1: no clock; window.__drive.set(e) moves time (for frame-by-frame video).
// Everything here is SIMULATED.

const q = () => new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
const PAINT = ["#d1d5db", "#f3f4f6", "#1f2937", "#6b7280", "#9ca3af", "#1e3a8a", "#7f1d1d", "#e5e7eb", "#374151"];
const paint = (id) => { let h = 0; for (let i = 0; i < id.length; i += 1) h = (h * 31 + id.charCodeAt(i)) >>> 0; return PAINT[h % PAINT.length]; };
const LEAD = 45; // metres of approach road before the gate
const GATE_SPEED = 2.5; // m/s past the gate and the screen (about 6 mph)
const LOT_SPEED = 4; // m/s in the lot (about 9 mph), the simulator's speed
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;
const hhmm = (sec) => { const h = Math.floor(sec / 3600), m = Math.floor((sec % 3600) / 60); return `${8 + h}:${String(m).padStart(2, "0")}`; };
const rowOf = (s) => s.zone.match(/^[A-Z]+/)?.[0] || "";

function useScene({ n, seed, t }) {
  return useMemo(() => {
    const world = createWorld({
      n, config: "E", scenario: "peak", adoption: 0.25, seed, parkLeg: true,
      ptz: { ...DEFAULT_PARAMS.ptz, count: Math.max(1, Math.round((3 * n) / 250)), height: 10, mounts: ["light"] },
    });
    world.step(t);
    const lot = world.lot, gate = lot.gates[0];
    const cx = lot.spaces.reduce((a, s) => a + s.x, 0) / lot.spaces.length, cy = lot.spaces.reduce((a, s) => a + s.y, 0) / lot.spaces.length;
    const d = Math.hypot(cx - gate.x, cy - gate.y) || 1;
    const groups = signGroups(lot.zones, gate, { x: (cx - gate.x) / d, y: (cy - gate.y) / d });
    const lines = signLines(world.engine.zoneSummary(world.now), groups, { inside: world.engine.inside });
    const snap = world.snapshot();
    const plans = planArrivals(lot, snap, { signLines: lines, groups });
    const appLot = simLotToApp(lot, { building: true });
    const ids = lot.spaces.map((s) => s.id);
    const stallById = new Map(appLot.stalls.map((s) => [s.id, s]));
    const parked = lot.spaces.filter((s, i) => snap.spaces[i].occ).map((s) => {
      const st = stallById.get(s.id);
      return { key: s.id, x: st.centroid.x, y: st.centroid.y, heading: st.heading, color: paint(s.id) };
    });
    const known = appStatuses(world.engine, ids, world.now);
    const plain = new Map(ids.map((id) => [id, { status: "plain" }]));
    const occupancy = snap.spaces.filter((s) => s.occ).length / snap.spaces.length;
    // The approach: road outside the gate, so the driver sees the entrance (and its screen) coming.
    const entry = plans.entry, dl = Math.hypot(entry.x - gate.x, entry.y - gate.y) || 1;
    const inward = { x: (entry.x - gate.x) / dl, y: (entry.y - gate.y) / dl };
    const right = { x: -inward.y, y: inward.x };
    const lead = { x: gate.x - inward.x * LEAD, y: gate.y - inward.y * LEAD };
    // How each car moves: rounded corners, slower past the gate, braking into the space.
    const trips = {};
    for (const k of ["app", "sign", "none"]) {
      const plan = plans[k];
      if (!plan) { trips[k] = null; continue; }
      const corners = [lead, ...plan.path];
      const prof = speedProfile(smoothPath(corners, { radius: 5 }), { vMax: LOT_SPEED, slow: [-26, -20, -14, -8, -2, 3].map((o) => ({ at: LEAD + o, v: GATE_SPEED })) });
      const tGate = timeAt(prof, LEAD);
      trips[k] = { plan, corners, prof, tGate, seconds: prof.duration - tGate, tSearch: plan.searchFrom != null ? timeAt(prof, LEAD + plan.searchFrom) : null };
    }
    // The entrance screen: a roadside screen (3.2 m x 1.8 m, like a 145-inch outdoor
    // display) on the driver's right 10 m before the gate, turned 20 degrees towards the cars coming in.
    const at = { x: gate.x + right.x * 5 - inward.x * 10, y: gate.y + right.y * 5 - inward.y * 10 };
    const c20 = Math.cos(0.35), s20 = Math.sin(0.35);
    const face = { x: -inward.x * c20 - right.x * s20, y: -inward.y * c20 - right.y * s20 };
    const a = appLot.toApp(at), b = appLot.toApp({ x: at.x + face.x, y: at.y + face.y });
    const sign = { sim: at, app: a, facing: { x: b.x - a.x, y: b.y - a.y } };
    return { world, lot, appLot, lines, plans, trips, parked, known, plain, stallById, occupancy, clock: world.now, sign };
  }, [n, seed, t]);
}

// The roadside screen shows exactly the /sign?style=app screen: the lot as the
// app draws it (free spaces lit) and the free spaces per area. Drawn into a
// canvas: a still of the 3D lot on the left, the side panel on the right.
function useSignCanvas(scene) {
  const [state, setState] = useState({ canvas: null, version: 0 });
  useEffect(() => {
    let gone = false, lotScene = null;
    const W = 1600, H = 900, mapW = Math.round(W * 0.66);
    const canvas = document.createElement("canvas");
    canvas.width = W; canvas.height = H;
    const g = canvas.getContext("2d");
    const paintPanel = (still) => {
      g.fillStyle = "#0a0f14"; g.fillRect(0, 0, W, H);
      if (still) g.drawImage(still, 0, 0, mapW, H);
      const x0 = mapW, pw = W - mapW, vh = H / 100, pad = 3 * vh;
      g.fillStyle = "#070b12"; g.fillRect(x0, 0, pw, H);
      g.fillStyle = "rgba(255,255,255,0.1)"; g.fillRect(x0, 0, 2, H);
      const { lines } = scene;
      g.textBaseline = "middle";
      g.font = `800 ${4.2 * vh}px Inter, system-ui, sans-serif`; g.fillStyle = "#fff"; g.textAlign = "left";
      g.fillText("FREE SPACES", x0 + pad, pad + 3 * vh);
      g.font = `900 ${5 * vh}px Inter, system-ui, sans-serif`; g.textAlign = "right"; g.fillStyle = lines.full ? "#f87171" : "#6ee7b7";
      g.fillText(lines.full ? "FULL" : String(lines.total), W - pad, pad + 3 * vh);
      let y = pad + 7.5 * vh;
      const rowH = 9.6 * vh;
      for (const r of lines.rows) {
        g.fillStyle = "rgba(255,255,255,0.04)";
        g.beginPath(); g.roundRect(x0 + pad, y, pw - 2 * pad, rowH, 1.4 * vh); g.fill();
        const cy = y + rowH / 2;
        g.fillStyle = "#fff"; g.textAlign = "center"; g.font = `900 ${6 * vh}px Inter, system-ui, sans-serif`;
        g.fillText(r.arrow, x0 + pad + 5 * vh, cy);
        g.textAlign = "left"; g.font = `700 ${3.4 * vh}px Inter, system-ui, sans-serif`;
        g.fillText(r.label, x0 + pad + 10 * vh, cy);
        g.textAlign = "right"; g.font = `900 ${6 * vh}px Inter, system-ui, sans-serif`;
        g.fillStyle = r.full ? "#f87171" : r.forYou <= 5 ? "#fcd34d" : "#6ee7b7";
        g.fillText(r.full ? "FULL" : String(r.forYou), W - pad - 1.6 * vh, cy);
        y += rowH + 1.6 * vh;
      }
      // directions box, legend, demo note (bottom)
      const by = H - pad - 4 * vh - 3.4 * vh - 12 * vh;
      g.fillStyle = "rgba(16,185,129,0.15)"; g.strokeStyle = "rgba(52,211,153,0.3)"; g.lineWidth = 2;
      g.beginPath(); g.roundRect(x0 + pad, by, pw - 2 * pad, 11 * vh, 1.4 * vh); g.fill(); g.stroke();
      g.textAlign = "left"; g.font = `700 ${2.4 * vh}px Inter, system-ui, sans-serif`; g.fillStyle = "#a7f3d0";
      g.fillText("Directions to a free space:", x0 + pad + 1.8 * vh, by + 3.6 * vh);
      g.font = `400 ${2.4 * vh}px Inter, system-ui, sans-serif`; g.fillStyle = "#fff";
      g.fillText("open the SmartPark app", x0 + pad + 1.8 * vh, by + 7.4 * vh);
      const ly = by + 14.5 * vh;
      let lx = x0 + pad;
      g.font = `400 ${1.7 * vh}px Inter, system-ui, sans-serif`;
      for (const [c, t] of [["rgba(16,185,129,0.7)", "free"], ["rgba(239,68,68,0.8)", "taken"], ["#64748b", "not checked yet"]]) {
        g.fillStyle = c; g.fillRect(lx, ly - 0.7 * vh, 1.4 * vh, 1.4 * vh);
        g.fillStyle = "rgba(255,255,255,0.6)"; g.fillText(t, lx + 2 * vh, ly);
        lx += g.measureText(t).width + 4.4 * vh;
      }
      g.fillStyle = "rgba(255,255,255,0.4)"; g.font = `400 ${1.6 * vh}px Inter, system-ui, sans-serif`;
      g.fillText(`SIMULATED DATA (demo) · ${hhmm(scene.clock)}`, x0 + pad, H - pad);
    };
    paintPanel(null);
    setState({ canvas, version: 1 });
    // A still of the lot from the app's own 3D view.
    import("@/lib/three/lotScene").then(({ LotScene }) => {
      if (gone) return;
      const off = document.createElement("canvas");
      lotScene = new LotScene(off);
      lotScene.setTheme("dark");
      lotScene.setLot({ lot: scene.appLot, features: null, sceneImages: null, rect: null });
      lotScene.setStatuses(scene.known);
      lotScene.setCars(scene.parked);
      lotScene.setMode("bird");
      const shoot = (v) => {
        if (gone) return;
        const still = lotScene.renderStill(mapW, H);
        paintPanel(still);
        setState({ canvas, version: v });
      };
      setTimeout(() => shoot(2), 300);
      setTimeout(() => { shoot(3); lotScene.dispose(); lotScene = null; }, 1500);
    });
    return () => { gone = true; lotScene?.dispose(); };
  }, [scene]);
  return state;
}

const KINDS = [
  { key: "app", title: "With the SmartPark app", tone: "text-sky-300", ring: "border-sky-500/60" },
  { key: "sign", title: "Entrance screen only", tone: "text-emerald-300", ring: "border-emerald-500/60" },
  { key: "none", title: "No help", tone: "text-amber-300", ring: "border-amber-500/60" },
];

// How much there is to look at on each side of the car (0..1): spaces 3-10 m
// to the side and up to 15 m ahead. Smooth in position, so the head does not jerk.
function sidesWithSpaces(spaces, pose) {
  const cx = Math.cos(pose.heading), cy = Math.sin(pose.heading);
  let L = 0, R = 0;
  for (const s of spaces) {
    const dx = s.x - pose.x, dy = s.y - pose.y;
    const ahead = dx * cx + dy * cy, side = -dx * cy + dy * cx; // side > 0: right (x east, y south)
    if (ahead < -4 || ahead > 18) continue;
    const w = Math.exp(-(((Math.abs(side) - 6) / 3) ** 2)) * Math.exp(-(((ahead - 6) / 8) ** 2));
    if (side > 0) R += w; else L += w;
  }
  const k = 1 / (Math.max(L, R) + 1.5);
  return { L: Math.min(1, L * k * 1.5), R: Math.min(1, R * k * 1.5) };
}

// Steering wheel angle (degrees) from how fast the heading turns per metre.
function wheelAngle(prof, s) {
  const i = Math.max(1, Math.min(prof.s.length - 2, Math.round(s / (prof.s[1] - prof.s[0] || 0.25))));
  const j0 = Math.max(0, i - 4), j1 = Math.min(prof.s.length - 1, i + 4);
  let dh = prof.h[j1] - prof.h[j0];
  dh = Math.atan2(Math.sin(dh), Math.cos(dh));
  const curv = dh / Math.max(0.1, prof.s[j1] - prof.s[j0]);
  return Math.max(-400, Math.min(400, (Math.atan(curv * 2.7) * 15 * 180) / Math.PI));
}

// The inside of a left-hand-drive car, drawn over the 3D view from the driver's seat.
function Cockpit({ wheel, mph, children }) {
  return (
    <div className="absolute inset-0 pointer-events-none">
      <svg className="absolute inset-0 h-full w-full" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMax slice" aria-hidden>
        <defs>
          <linearGradient id="hood" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#2b4a8c" /><stop offset="0.35" stopColor="#173069" /><stop offset="1" stopColor="#0c1a3d" /></linearGradient>
          <linearGradient id="dash" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#23262b" /><stop offset="0.25" stopColor="#15171a" /><stop offset="1" stopColor="#0a0b0d" /></linearGradient>
          <linearGradient id="glass" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#fff" stopOpacity="0.05" /><stop offset="0.5" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#fff" stopOpacity="0.03" /></linearGradient>
          <linearGradient id="mirror" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#3a4250" /><stop offset="1" stopColor="#1a1e25" /></linearGradient>
          <radialGradient id="gauge"><stop offset="0" stopColor="#0d1522" /><stop offset="1" stopColor="#05080d" /></radialGradient>
        </defs>
        <rect width="1600" height="900" fill="url(#glass)" />
        {/* hood seen over the dashboard */}
        <path d="M60 760 C 420 650, 1180 650, 1560 760 L1600 900 L0 900 Z" fill="url(#hood)" />
        <path d="M300 712 C 620 668, 980 668, 1300 712" stroke="#5d7fc4" strokeOpacity="0.35" strokeWidth="3" fill="none" />
        {/* dashboard */}
        <path d="M0 790 C 300 735, 1300 735, 1600 790 L1600 900 L0 900 Z" fill="url(#dash)" />
        <path d="M0 790 C 300 735, 1300 735, 1600 790" stroke="#2e3238" strokeWidth="3" fill="none" />
        {/* roof lining and the two front pillars (the driver sits on the left: the left pillar is nearer and wider) */}
        <path d="M0 0 H1600 V58 C 1150 96, 450 96, 0 58 Z" fill="#0c0d0f" />
        <path d="M0 0 H230 L95 640 L0 700 Z" fill="#0e1013" />
        <path d="M230 0 L95 640" stroke="#20242a" strokeWidth="4" />
        <path d="M1500 0 H1600 V610 L1572 600 Z" fill="#0e1013" />
        {/* side mirrors */}
        <path d="M18 600 q-6 -60 60 -66 l70 -6 q24 2 20 30 l-8 60 q-4 20 -28 20 l-90 4 q-20 0 -24 -42z" fill="#111317" />
        <path d="M36 604 q-2 -46 44 -50 l58 -4 q12 2 10 18 l-6 46 q-2 10 -14 10 l-74 2 q-14 0 -18 -22z" fill="url(#mirror)" />
        <path d="M1540 590 l40 -4 q14 0 14 14 l0 70 l-58 2 q-10 -2 -10 -14 l2 -52 q2 -16 12 -16z" fill="#111317" />
        <path d="M1548 598 l34 -3 q6 0 6 8 l0 58 l-44 2 q-4 -2 -4 -8 l2 -48 q0 -8 6 -9z" fill="url(#mirror)" />
        {/* rear-view mirror (in the middle of the car: to the right of the driver's eyes) */}
        <rect x="1128" y="40" width="22" height="60" rx="6" fill="#0c0d0f" />
        <rect x="1000" y="86" width="290" height="86" rx="28" fill="#0f1114" />
        <rect x="1012" y="96" width="266" height="66" rx="22" fill="url(#mirror)" />
        {/* instrument cluster behind the wheel */}
        <path d="M600 800 C 600 740, 1000 740, 1000 800 Z" fill="#0b0c0e" />
        <circle cx="720" cy="812" r="52" fill="url(#gauge)" stroke="#2b3440" strokeWidth="3" />
        <circle cx="880" cy="812" r="52" fill="url(#gauge)" stroke="#2b3440" strokeWidth="3" />
        <text x="720" y="812" textAnchor="middle" fill="#e2e8f0" fontSize="34" fontWeight="800" fontFamily="Inter, system-ui, sans-serif">{Math.round(mph)}</text>
        <text x="720" y="840" textAnchor="middle" fill="#94a3b8" fontSize="14" fontFamily="Inter, system-ui, sans-serif">mph</text>
        <text x="880" y="824" textAnchor="middle" fill={mph < 0.5 ? "#e2e8f0" : "#60a5fa"} fontSize="34" fontWeight="800" fontFamily="Inter, system-ui, sans-serif">{mph < 0.5 ? "P" : "D"}</text>
        {/* steering wheel: it turns with the car */}
        <g transform={`rotate(${wheel} 800 1060)`}>
          <circle cx="800" cy="1060" r="330" fill="none" stroke="#0a0a0b" strokeWidth="52" />
          <circle cx="800" cy="1060" r="330" fill="none" stroke="#2a2c30" strokeWidth="4" strokeDasharray="6 10" strokeOpacity="0.5" />
          <path d="M478 1000 L700 1010 L800 1060 L900 1010 L1122 1000" stroke="#0f1012" strokeWidth="46" fill="none" strokeLinejoin="round" />
          <circle cx="800" cy="1060" r="96" fill="#0f1012" stroke="#26282c" strokeWidth="4" />
          <circle cx="800" cy="1036" r="20" fill="none" stroke="#3b3f46" strokeWidth="4" />
        </g>
      </svg>
      {children}
    </div>
  );
}

// SmartPark on the phone: the app's 3D guide with a turn-by-turn card, as in the app.
function Phone({ scene, trip, driver, done, eta, clock, turn }) {
  const s = trip.plan.space;
  const route = useMemo(() => trip.plan.path.map(scene.appLot.toApp), [trip, scene.appLot]);
  const target = scene.stallById.get(s.id);
  const arrow = done ? "✓" : !turn ? "↑" : turn.last ? (turn.dir === "left" ? "⬑" : "⬏") : turn.dir === "left" ? "↰" : "↱";
  const line = done ? `Parked in Row ${rowOf(s)}, space ${s.idx + 1}` : !turn ? "Continue straight" : turn.last ? `Space ${rowOf(s)}${s.idx + 1} on your ${turn.dir}` : `In ${Math.max(5, Math.round(turn.in / 5) * 5)} m, turn ${turn.dir}`;
  return (
    <div className="absolute bottom-[14%] right-[13%] h-[64%] aspect-[9/19]">
      {/* vent clip mount */}
      <div className="absolute -bottom-[7%] left-1/2 -translate-x-1/2 w-[34%] h-[9%] rounded-md bg-[#15171a] border border-black" />
      <div className="relative h-full w-full rounded-[18px] bg-[#0b0b0c] p-[4px] shadow-[0_10px_30px_rgba(0,0,0,0.7)] ring-1 ring-[#3a3d42]">
        <div className="relative h-full w-full rounded-[14px] overflow-hidden bg-[#0a0f14]">
          <Suspense fallback={null}>
            <Guide3D lot={scene.appLot} features={null} scene={null} rect={null} statuses={scene.known} cars={driver.cars} tracks={[]} snap={driver.snap}
              guidance={{ route, target, driver: { vehicle_id: "you", ground: driver.ground, heading: driver.heading, remaining: driver.remaining } }} theme="dark" mode="driver" />
          </Suspense>
          {/* status bar */}
          <div className="absolute top-0 inset-x-0 h-[4.5%] flex items-center justify-between px-[7%] text-[8px] font-semibold text-white/90 bg-black/30">
            <span>{clock}</span>
            <span className="absolute left-1/2 -translate-x-1/2 top-[18%] w-[28%] h-[62%] rounded-full bg-black" />
            <span className="tracking-tighter">▂▄▆ ▮</span>
          </div>
          {/* turn-by-turn card */}
          <div className="absolute top-[5.5%] inset-x-[4%] rounded-xl bg-[#0b3b6e]/95 px-2 py-1.5 text-white shadow-lg">
            <div className="flex items-center gap-1.5">
              <span className="text-[20px] leading-none font-black">{arrow}</span>
              <span className="text-[10.5px] leading-tight font-bold">{line}</span>
            </div>
            <div className="text-[8.5px] text-sky-100/80 mt-0.5">Row {rowOf(s)} · {s.idx + 1} · free, checked by camera</div>
          </div>
          {/* bottom bar */}
          <div className="absolute bottom-0 inset-x-0 bg-black/75 px-2 py-1 flex items-center justify-between text-[9px] text-white">
            <span className="font-bold">{done ? "Arrived" : `${mmss(eta)} to your space`}</span>
            <span className="text-white/70">{trip.plan.walk} m walk</span>
          </div>
        </div>
      </div>
    </div>
  );
}

function Pane({ kind, scene, trip, e, view, snap, signProps }) {
  const { appLot, parked, known, plain, stallById, lines, sign } = scene;
  const pov = view === "pov";
  const tau = trip ? e + trip.tGate : 0; // this car's own clock (s since it started the approach)
  const pose = trip ? poseAt(trip.prof, tau) : null;
  const done = Boolean(pose?.done);
  const inLot = pose ? pose.s - LEAD : 0;
  const ego = pose ? appLot.toApp(pose) : null;
  const heading = pose ? pose.heading + (appLot.turned ? Math.PI : 0) : 0;
  // Where the driver looks. Screen only: at the screen while passing it.
  // No information (and the screen driver once in the area): glancing left and
  // right along the rows, calming down while pulling in.
  let look = 0;
  if (pov && pose && !done) {
    if (kind.key === "sign") {
      const dx = sign.sim.x - pose.x, dy = sign.sim.y - pose.y, dist = Math.hypot(dx, dy);
      let ang = Math.atan2(dy, dx) - pose.heading;
      ang = Math.atan2(Math.sin(ang), Math.cos(ang));
      const w = Math.min(1, Math.max(0, (36 - dist) / 10)) * Math.min(1, Math.max(0, (1.25 - Math.abs(ang)) / 0.45));
      look += w * Math.max(-0.75, Math.min(0.75, ang));
    }
    if (trip.tSearch != null && tau > trip.tSearch) {
      // Glance at the side(s) that have spaces: both ways along an aisle, inwards along the edge of the lot.
      const fade = Math.min(1, (tau - trip.tSearch) / 2) * Math.min(1, Math.max(0, (trip.prof.duration - tau - 3) / 3));
      const { L, R } = sidesWithSpaces(scene.lot.spaces, pose);
      const sw = Math.sin(((tau - trip.tSearch) * 2 * Math.PI) / 9);
      look += 0.55 * fade * (R * (0.5 + 0.5 * sw) - L * (0.5 - 0.5 * sw));
    }
  }
  const mph = pose ? pose.v * 2.237 : 0;
  const wheel = pose && !done ? wheelAngle(trip.prof, pose.s) : 0;
  const others = useMemo(() => parked.filter((c) => !(done && c.key === trip?.plan.space.id)), [parked, done, trip]);
  const withMe = useMemo(() => (ego ? [...others, { key: "you", x: ego.x, y: ego.y, heading, color: "#3b82f6", you: true }] : others), [others, ego?.x, ego?.y, heading]);
  const route = useMemo(() => (kind.key === "app" && trip ? trip.plan.path.map(appLot.toApp) : []), [kind.key, trip, appLot]);
  const target = kind.key === "app" && trip ? stallById.get(trip.plan.space.id) : null;
  const remaining = pose ? trip.prof.s[trip.prof.s.length - 1] - pose.s : 0;
  const driver = ego ? { vehicle_id: "you", ground: ego, heading, remaining, look } : null;
  const plan = trip?.plan;
  const event = plan ? (inLot < 0 ? { text: kind.key === "sign" ? "Coming in: reading the screen at the entrance" : "Coming in" } : // event.at is metres along the path; smoothed corners shorten the path, so "Parked" shows once stopped
    [...plan.events].reverse().find((x) => (/^Parked/.test(x.text) ? done : x.at <= inLot + 0.01))) : null;
  const seconds = trip ? Math.min(trip.seconds, Math.max(0, e)) : 0;
  const turn = trip && kind.key === "app" ? nextTurn(trip.corners, pose.s) : null;

  return (
    <div className={`relative min-h-0 min-w-0 border ${kind.ring} rounded-xl overflow-hidden bg-[#0a0f14]`}>
      <div className="absolute inset-0">
        <Suspense fallback={<div className="p-4 text-white/60">Loading the 3D lot…</div>}>
          <Guide3D lot={appLot} features={null} scene={null} rect={null} statuses={kind.key === "app" && !pov ? known : plain} cars={pov ? others : withMe} tracks={[]}
            props={kind.key === "sign" ? signProps : null} snap={snap}
            guidance={driver ? { route: pov ? [] : route, target: pov ? null : target, driver } : null} theme={pov ? "light" : "dark"} mode={pov ? "cockpit" : "driver"} />
        </Suspense>
      </div>
      {pov && (
        <Cockpit wheel={wheel} mph={mph}>
          {kind.key === "app" && trip && (
            <Phone scene={scene} trip={trip} done={done} eta={Math.max(0, trip.prof.duration - tau)} clock={hhmm(scene.clock)} turn={turn}
              driver={{ ground: ego, heading, remaining, cars: withMe, snap }} />
          )}
        </Cockpit>
      )}
      <div className="absolute left-0 right-0 top-0 px-3 pt-2 pb-6 bg-gradient-to-b from-black/80 to-transparent pointer-events-none">
        <div className="flex items-baseline justify-between gap-2">
          <div className={`font-extrabold text-lg ${kind.tone}`}>{kind.title}</div>
          <div className="font-black text-3xl tabular-nums text-white">{mmss(seconds)}</div>
        </div>
        <div className="text-sm text-white/85 max-w-[70%]">{plan ? event?.text : "No free space found"}</div>
      </div>
      {!pov && kind.key === "sign" && e < 20 && (
        <div className="absolute right-3 top-24 w-56 rounded-lg bg-[#0a0f18]/95 border border-white/15 p-2 text-white pointer-events-none">
          <div className="flex justify-between text-xs font-extrabold"><span>FREE SPACES</span><span className="text-emerald-300">{lines.total}</span></div>
          {lines.rows.map((r) => (
            <div key={r.id} className="flex items-center justify-between text-sm font-bold mt-1">
              <span><span className="mr-1">{r.arrow}</span>{r.label}</span>
              <span className={r.full ? "text-red-400" : "text-emerald-300"}>{r.full ? "FULL" : r.forYou}</span>
            </div>
          ))}
        </div>
      )}
      {done && (
        <div className={`absolute rounded-lg bg-black/80 px-3 py-2 text-white pointer-events-none ${pov ? "left-1/2 -translate-x-1/2 top-[22%]" : "left-3 right-3 bottom-3"}`}>
          <div className="font-extrabold whitespace-nowrap">Parked after {mmss(trip.seconds)} in the lot</div>
          <div className="text-sm text-white/75 whitespace-nowrap">then {plan.walk} m to the door (about {mmss(plan.walk / 1.4)} on foot)</div>
        </div>
      )}
    </div>
  );
}

export default function DriveCompare() {
  const params = q();
  const n = Math.max(40, Math.min(1000, Number(params.get("n")) || 250));
  const seed = Number(params.get("seed")) || 3;
  const t = Number(params.get("t")) || 3600;
  const speed = Math.max(0.25, Math.min(10, Number(params.get("speed")) || 2));
  const view = params.get("view") === "chase" ? "chase" : "pov";
  const capture = params.get("capture") === "1";
  const scene = useScene({ n, seed, t });
  const signImg = useSignCanvas(scene);
  const signProps = useMemo(() => (signImg.canvas
    ? [{ x: scene.sign.app.x, y: scene.sign.app.y, facing: scene.sign.facing, canvas: signImg.canvas, width: 3.2, height: 1.8, lift: 1.3, v: signImg.version }]
    : null), [signImg, scene]);
  const tGate = scene.trips.app?.tGate ?? LEAD / LOT_SPEED;
  const longest = Math.max(...KINDS.map((k) => scene.trips[k.key]?.seconds || 0)) + 2;
  // Playback: the approach and the first seconds inside in real time (time to
  // read the screen), then at the chosen speed. e: simulated seconds since the gate.
  const at = (r) => { const slow = tGate + 4; return (r < slow ? r : slow + (r - slow) * speed) - tGate; };
  const [e, setE] = useState(-tGate);
  const [run, setRun] = useState(0);
  useEffect(() => {
    if (capture) {
      const slow = tGate + 4;
      window.__drive = { set: (x) => setE(x), at, realDuration: slow + (longest + tGate - slow) / speed + 2, ready: () => signImg.version >= 3 };
      return undefined;
    }
    let raf, start = null;
    const tick = (now) => {
      if (start === null) start = now;
      const x = at((now - start) / 1000);
      setE(x);
      if (x < longest) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [speed, longest, run, capture, tGate, signImg.version]);
  const pov = view === "pov";

  return (
    <div className="h-screen w-full bg-[#05080c] text-white flex flex-col p-2 gap-2" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="text-sm text-white/80">
          <span className="font-bold text-white">Same lot, same moment, three drivers{pov ? ", from the driver's seat" : ""}.</span> {scene.lot.n} spaces, {Math.round(scene.occupancy * 100)}% full, all going to the {scene.lot.dests[0].id.toLowerCase()} at the far end.
        </div>
        {!capture && (
          <div className="flex gap-2">
            <a href={`?view=${pov ? "chase" : "pov"}&seed=${seed}&t=${t}&n=${n}&speed=${speed}`} className="rounded-md bg-white/10 hover:bg-white/20 px-3 py-1 text-sm font-semibold">{pov ? "View from behind" : "Driver's seat"}</a>
            <button type="button" onClick={() => { setE(-tGate); setRun((r) => r + 1); }} className="rounded-md bg-white/10 hover:bg-white/20 px-3 py-1 text-sm font-semibold">Replay</button>
          </div>
        )}
      </div>
      <div className={`flex-1 min-h-0 grid gap-2 ${pov ? "grid-cols-1 lg:grid-cols-2 lg:grid-rows-2" : "grid-cols-1 lg:grid-cols-3"}`}>
        {KINDS.map((k) => <Pane key={k.key} kind={k} scene={scene} trip={scene.trips[k.key]} e={e} view={view} snap={capture} signProps={signProps} />)}
        {pov && (
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm text-white/80 flex flex-col gap-2 overflow-auto">
            <div className="font-bold text-white">What each driver has</div>
            <div><span className="text-sky-300 font-semibold">App:</span> SmartPark on the phone on the dash: the lot with free spaces in green and turn-by-turn directions to the free space nearest the door.</div>
            <div><span className="text-emerald-300 font-semibold">Entrance screen:</span> a roadside screen at the gate showing the same lot view and the free spaces per area, read while rolling past at about 6 mph. No directions: they head to that area and look.</div>
            <div><span className="text-amber-300 font-semibold">No help:</span> starts with the rows nearest the door and looks left and right, row by row.</div>
            <div className="mt-auto grid grid-cols-3 gap-2 text-center">
              {KINDS.map((k) => (
                <div key={k.key} className="rounded-lg bg-black/40 p-2">
                  <div className={`text-xs font-semibold ${k.tone}`}>{k.title.replace("With the ", "")}</div>
                  {scene.trips[k.key] && e >= scene.trips[k.key].seconds ? (
                    <>
                      <div className="text-2xl font-black tabular-nums">{mmss(scene.trips[k.key].seconds)}</div>
                      <div className="text-[11px] font-semibold text-emerald-300">✓ parked</div>
                    </>
                  ) : (
                    <>
                      <div className="text-2xl font-black tabular-nums text-white/45">{scene.trips[k.key] ? mmss(Math.max(0, e)) : "–"}</div>
                      <div className="text-[11px] text-white/55">still looking…</div>
                    </>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      <div className="px-1 text-[11px] leading-snug text-white/55">
        SIMULATED: one arrival in a simulated lot at the morning peak (3 PTZ cameras on existing 10 m light poles + entrance/exit cameras). The entrance plays in real time, then {speed}× speed; clocks start at the gate.
        Cars drive up to 9 mph and 6 mph past the gate, slowing for turns. Without the app, drivers try rows nearest the door first and miss a free space 8% of the time (the simulator&apos;s rules). The app shows what the system believes; cars are where they really are.
        Over many simulated peak arrivals (250 spaces): app drivers searched 45 s on average, others 82 s. The screen-only case has not been measured over many runs yet.
      </div>
    </div>
  );
}
