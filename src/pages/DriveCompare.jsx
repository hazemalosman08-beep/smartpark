import React, { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { createWorld, DEFAULT_PARAMS } from "@/lib/hybrid/sim/world";
import { signGroups, signLines } from "@/lib/hybrid/sign";
import { appStatuses, simLotToApp } from "@/lib/hybrid/sim/appLot";
import { along, DRIVE_SPEED, pathLength, planArrivals } from "@/lib/hybrid/sim/driveDemo";

const Guide3D = lazy(() => import("@/components/SmartPark/Guide3D"));

// /drive: one arrival, three drivers side by side. Same simulated lot at the
// same moment: with the SmartPark app (on a phone on the dash), with only the
// entrance sign (a board at the gate), with nothing (looking around).
// ?view=pov (default: from the driver's seat) or chase (from behind the car)
// ?n=250 ?seed=3 ?t=3600 (simulated seconds after 8:00) ?speed=2 (playback).
// Everything here is SIMULATED.

const q = () => new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
const PAINT = ["#d1d5db", "#f3f4f6", "#1f2937", "#6b7280", "#9ca3af", "#1e3a8a", "#7f1d1d", "#e5e7eb", "#374151"];
const paint = (id) => { let h = 0; for (let i = 0; i < id.length; i += 1) h = (h * 31 + id.charCodeAt(i)) >>> 0; return PAINT[h % PAINT.length]; };
const LEAD = 45; // metres of approach road shown before the gate
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, "0")}`;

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
    // The approach: 45 m of road outside the gate, so the driver sees the entrance (and its sign) coming.
    const entry = plans.entry, dl = Math.hypot(entry.x - gate.x, entry.y - gate.y) || 1;
    const inward = { x: (entry.x - gate.x) / dl, y: (entry.y - gate.y) / dl };
    const lead = { x: gate.x - inward.x * LEAD, y: gate.y - inward.y * LEAD };
    // The entrance sign: on the driver's right just inside the gate, facing the cars coming in.
    const right = { x: -inward.y, y: inward.x };
    const at = { x: gate.x + right.x * 6.5 + inward.x * 4, y: gate.y + right.y * 6.5 + inward.y * 4 };
    const a = appLot.toApp(at), b = appLot.toApp({ x: at.x - inward.x, y: at.y - inward.y });
    const canvas = typeof document === "undefined" ? null : document.createElement("canvas");
    if (canvas) drawSign(canvas, lines);
    const signProps = canvas ? [{ x: a.x, y: a.y, facing: { x: b.x - a.x, y: b.y - a.y }, canvas, width: 6, height: 3.5, lift: 1.9 }] : [];
    return { world, lot, appLot, lines, plans, parked, known, plain, stallById, occupancy, clock: world.now, lead, signProps };
  }, [n, seed, t]);
}


// The entrance board, drawn like the /sign "screen" style: big rows, one arrow and one number each.
function drawSign(canvas, lines) {
  canvas.width = 1024; canvas.height = 600;
  const g = canvas.getContext("2d");
  g.fillStyle = "#0a0f18"; g.fillRect(0, 0, 1024, 600);
  g.font = "800 64px Inter, system-ui, sans-serif"; g.textBaseline = "middle";
  g.fillStyle = "#fff"; g.textAlign = "left"; g.fillText("FREE SPACES", 40, 60);
  g.textAlign = "right"; g.fillStyle = lines.full ? "#f87171" : "#6ee7b7"; g.fillText(lines.full ? "FULL" : String(lines.total), 984, 60);
  const rows = lines.rows.slice(0, 4), h = 500 / Math.max(1, rows.length);
  rows.forEach((r, i) => {
    const y = 110 + i * h, cy = y + h / 2;
    g.fillStyle = r.full ? "rgba(127,29,29,0.6)" : "rgba(6,78,59,0.55)";
    g.beginPath(); g.roundRect(24, y + 6, 976, h - 12, 18); g.fill();
    g.fillStyle = "#fff"; g.textAlign = "left";
    g.font = `900 ${Math.round(h * 0.62)}px Inter, system-ui, sans-serif`; g.fillText(r.arrow, 48, cy);
    g.font = `800 ${Math.round(h * 0.42)}px Inter, system-ui, sans-serif`; g.fillText(r.label, 170, cy);
    g.textAlign = "right"; g.fillStyle = r.full ? "#f87171" : "#6ee7b7";
    g.font = `900 ${Math.round(h * 0.58)}px Inter, system-ui, sans-serif`; g.fillText(r.full ? "FULL" : String(r.forYou), 976, cy);
  });
  g.fillStyle = "rgba(255,255,255,0.45)"; g.font = "600 22px Inter, system-ui, sans-serif"; g.textAlign = "left";
  g.fillText("SIMULATED DATA (demo)", 40, 588);
}

const KINDS = [
  { key: "app", title: "With the SmartPark app", tone: "text-sky-300", ring: "border-sky-500/60" },
  { key: "sign", title: "Entrance screen only", tone: "text-emerald-300", ring: "border-emerald-500/60" },
  { key: "none", title: "No help", tone: "text-amber-300", ring: "border-amber-500/60" },
];

// The inside of the car, drawn over the 3D view: pillars, mirror, dashboard, wheel.
function Cockpit({ children }) {
  return (
    <div className="absolute inset-0 pointer-events-none">
      <div className="absolute inset-y-0 left-0 w-[9%] bg-[#07090c]" style={{ clipPath: "polygon(0 0, 100% 0, 18% 100%, 0 100%)" }} />
      <div className="absolute inset-y-0 right-0 w-[9%] bg-[#07090c]" style={{ clipPath: "polygon(0 0, 100% 0, 100% 100%, 82% 100%)" }} />
      <div className="absolute top-0 inset-x-0 h-[5%] bg-[#07090c]" />
      <div className="absolute top-[5%] left-1/2 -translate-x-1/2 w-[16%] h-[7%] rounded-b-xl rounded-t-md bg-[#111418] border border-black shadow-lg" />
      <div className="absolute bottom-0 inset-x-0 h-[19%] bg-gradient-to-b from-[#1b1f25] to-[#0b0d10]" style={{ borderTopLeftRadius: "50% 70%", borderTopRightRadius: "50% 70%" }} />
      <svg className="absolute bottom-0 left-[22%] w-[34%]" viewBox="0 0 100 34" aria-hidden>
        <path d="M6 34 A44 44 0 0 1 94 34" fill="none" stroke="#050607" strokeWidth="8" />
        <path d="M6 34 A44 44 0 0 1 94 34" fill="none" stroke="#2a2f36" strokeWidth="2" />
        <rect x="42" y="24" width="16" height="10" rx="3" fill="#0b0d10" />
      </svg>
      {children}
    </div>
  );
}

function Pane({ kind, scene, plan, elapsed, view }) {
  const { appLot, parked, known, plain, stallById, lines, lead, signProps } = scene;
  const pov = view === "pov";
  const path = useMemo(() => (plan ? [lead, ...plan.path] : []), [plan, lead]);
  const total = plan ? pathLength(path) : 0;
  const d = Math.min(total, Math.max(0, LEAD + elapsed * DRIVE_SPEED));
  const inLot = d - LEAD; // metres past the gate
  const done = plan && d >= total;
  const p = plan ? along(path, d) : null;
  const ego = p ? appLot.toApp(p) : null;
  const heading = p ? p.heading + (appLot.turned ? Math.PI : 0) : 0;
  // Looking around for a space (no app): the head turns left and right, less so when pulling in.
  const left = total - d;
  const look = pov && plan?.searchFrom != null && inLot > plan.searchFrom && !done ? 0.6 * Math.sin(elapsed * 1.3) * Math.min(1, left / 10) : 0;
  const withMe = useMemo(() => {
    const list = parked.filter((c) => !(done && c.key === plan?.space?.id));
    if (ego) list.push({ key: "you", x: ego.x, y: ego.y, heading, color: "#60a5fa", you: true });
    return list;
  }, [parked, ego?.x, ego?.y, heading, done, plan]);
  const withoutMe = useMemo(() => parked.filter((c) => !(done && c.key === plan?.space?.id)), [parked, done, plan]);
  const route = useMemo(() => (kind.key === "app" && plan ? plan.path.map(appLot.toApp) : []), [kind.key, plan, appLot]);
  const target = kind.key === "app" && plan ? stallById.get(plan.space.id) : null;
  const driver = ego ? { vehicle_id: "you", ground: ego, heading, remaining: Math.max(0, total - d), look } : null;
  const event = plan ? (inLot < 0 ? { text: kind.key === "sign" ? "Coming in: the board at the gate shows the free spaces" : "Coming in" } : [...plan.events].reverse().find((e) => e.at <= inLot + 0.01)) : null;
  const seconds = plan ? Math.min(plan.seconds, Math.max(0, elapsed)) : 0;
  const props = kind.key === "sign" ? signProps : null;
  const statuses = kind.key === "app" && !pov ? known : plain;

  return (
    <div className={`relative min-h-0 min-w-0 border ${kind.ring} rounded-xl overflow-hidden bg-[#0a0f14]`}>
      <div className="absolute inset-0">
        <Suspense fallback={<div className="p-4 text-white/60">Loading the 3D lot…</div>}>
          <Guide3D lot={appLot} features={null} scene={null} rect={null} statuses={statuses} cars={pov ? withoutMe : withMe} tracks={[]} props={props}
            guidance={driver ? { route: pov ? [] : route, target: pov ? null : target, driver } : null} theme="dark" mode={pov ? "cockpit" : "driver"} />
        </Suspense>
      </div>
      {pov && (
        <Cockpit>
          {kind.key === "app" && (
            // The phone on its dash mount: the SmartPark app, with your route.
            <div className="absolute bottom-[3%] right-[13%] h-[58%] aspect-[9/17] rounded-[14px] bg-black p-[5px] shadow-2xl border border-[#2b2f36]">
              <div className="relative h-full w-full rounded-[10px] overflow-hidden bg-[#0a0f14]">
                <Suspense fallback={null}>
                  <Guide3D lot={appLot} features={null} scene={null} rect={null} statuses={known} cars={withMe} tracks={[]}
                    guidance={driver ? { route, target, driver: { ...driver, look: 0 } } : null} theme="dark" mode="driver" />
                </Suspense>
                <div className="absolute top-0 inset-x-0 bg-sky-600/95 px-1.5 py-1 text-[10px] leading-tight font-bold text-white">
                  {done ? "You're parked" : `Go to ${plan?.space ? `Row ${plan.space.zone.match(/^[A-Z]+/)?.[0]} · ${plan.space.idx + 1}` : "…"}`}
                  <div className="font-medium opacity-90">{plan ? `${plan.walk} m walk to the door` : ""}</div>
                </div>
                <div className="absolute bottom-0 inset-x-0 bg-black/70 px-1.5 py-0.5 text-[9px] text-white/80">SmartPark · simulated</div>
              </div>
              <div className="absolute -bottom-[3%] left-1/2 -translate-x-1/2 w-[30%] h-[4%] rounded bg-[#1f2329]" />
            </div>
          )}
        </Cockpit>
      )}
      <div className="absolute left-0 right-0 top-0 p-3 bg-gradient-to-b from-black/85 to-transparent pointer-events-none">
        <div className="flex items-baseline justify-between gap-2">
          <div className={`font-extrabold text-lg ${kind.tone}`}>{kind.title}</div>
          <div className="font-black text-3xl tabular-nums text-white">{mmss(seconds)}</div>
        </div>
        <div className="text-sm text-white/85 mt-0.5 min-h-[2.5em] max-w-[70%]">{plan ? event?.text : "No free space found"}</div>
      </div>
      {!pov && kind.key === "sign" && elapsed < 20 && (
        <div className="absolute right-3 top-24 w-56 rounded-lg bg-[#0a0f18]/95 border border-white/15 p-2 text-white pointer-events-none">
          <div className="flex justify-between text-xs font-extrabold"><span>FREE SPACES</span><span className="text-emerald-300">{lines.total}</span></div>
          {lines.rows.map((r) => (
            <div key={r.id} className="flex items-center justify-between text-sm font-bold mt-1">
              <span><span className="mr-1">{r.arrow}</span>{r.label}</span>
              <span className={r.full ? "text-red-400" : "text-emerald-300"}>{r.full ? "FULL" : r.forYou}</span>
            </div>
          ))}
          <div className="text-[10px] text-white/50 mt-1">the entrance screen, read while rolling in</div>
        </div>
      )}
      {done && (
        <div className={`absolute rounded-lg bg-black/80 p-3 text-white pointer-events-none ${pov ? "left-[12%] top-[30%] max-w-[46%]" : "left-3 right-3 bottom-3"}`}>
          <div className="font-extrabold">Parked after {mmss(plan.seconds)} of driving in the lot</div>
          <div className="text-sm text-white/75">then {plan.walk} m to the door (about {mmss(plan.walk / 1.4)} on foot)</div>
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
  const scene = useScene({ n, seed, t });
  const [elapsed, setElapsed] = useState(-LEAD / DRIVE_SPEED);
  const [run, setRun] = useState(0);
  const longest = Math.max(...["app", "sign", "none"].map((k) => scene.plans[k]?.seconds || 0));
  useEffect(() => {
    let raf, start = null;
    const tick = (now) => {
      if (start === null) start = now;
      // The approach to the gate and the first seconds inside play in real time
      // (time to read the board), then at the chosen speed. Clocks start at the gate.
      const r = (now - start) / 1000, slow = LEAD / DRIVE_SPEED + 3;
      const e = (r < slow ? r : slow + (r - slow) * speed) - LEAD / DRIVE_SPEED;
      setElapsed(e);
      if (e < longest + 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [speed, longest, run]);
  const pov = view === "pov";

  return (
    <div className="h-screen w-full bg-[#05080c] text-white flex flex-col p-2 gap-2" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="text-sm text-white/80">
          <span className="font-bold text-white">Same lot, same moment, three drivers{pov ? ", from the driver's seat" : ""}.</span> {scene.lot.n} spaces, {Math.round(scene.occupancy * 100)}% full, all heading to the {scene.lot.dests[0].id.toLowerCase()} at the far end.
        </div>
        <div className="flex gap-2">
          <a href={`?view=${pov ? "chase" : "pov"}&seed=${seed}&t=${t}&n=${n}&speed=${speed}`} className="rounded-md bg-white/10 hover:bg-white/20 px-3 py-1 text-sm font-semibold">{pov ? "View from behind" : "Driver's seat"}</a>
          <button type="button" onClick={() => { setElapsed(-LEAD / DRIVE_SPEED); setRun((r) => r + 1); }} className="rounded-md bg-white/10 hover:bg-white/20 px-3 py-1 text-sm font-semibold">Replay</button>
        </div>
      </div>
      <div className={`flex-1 min-h-0 grid gap-2 ${pov ? "grid-cols-1 lg:grid-cols-2 lg:grid-rows-2" : "grid-cols-1 lg:grid-cols-3"}`}>
        {KINDS.map((k) => <Pane key={k.key} kind={k} scene={scene} plan={scene.plans[k.key]} elapsed={elapsed} view={view} />)}
        {pov && (
          <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-sm text-white/80 flex flex-col gap-2 overflow-auto">
            <div className="font-bold text-white">What each driver has</div>
            <div><span className="text-sky-300 font-semibold">App:</span> the phone on the dash shows the lot with free spaces in green and a route to the free space nearest the door.</div>
            <div><span className="text-emerald-300 font-semibold">Entrance screen:</span> a board at the gate shows each area&apos;s free spaces, read while rolling past. No route: they head to that area and look.</div>
            <div><span className="text-amber-300 font-semibold">No help:</span> starts with the rows nearest the door and looks left and right, row by row.</div>
            <div className="mt-auto grid grid-cols-3 gap-2 text-center">
              {KINDS.map((k) => (
                <div key={k.key} className="rounded-lg bg-black/40 p-2">
                  <div className={`text-xs font-semibold ${k.tone}`}>{k.title.replace("With the ", "")}</div>
                  <div className="text-2xl font-black tabular-nums">{scene.plans[k.key] ? mmss(Math.min(scene.plans[k.key].seconds, Math.max(0, elapsed))) : "–"}</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
      <div className="px-1 text-[11px] leading-snug text-white/55">
        SIMULATED: one arrival in a simulated lot at the morning peak (3 PTZ cameras on existing 10 m light poles + entrance/exit cameras), the entrance in real time, then {speed}× speed. Clocks start at the gate.
        Without the app, drivers try rows nearest the door first and miss a free space 8% of the time (the simulator&apos;s rules). The app shows what the system believes; cars are where they really are.
        Over many simulated peak arrivals (250 spaces): app drivers searched 45 s on average, others 82 s. The screen-only case has not been measured over many runs yet.
      </div>
    </div>
  );
}
