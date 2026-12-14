import React, { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { createWorld, DEFAULT_PARAMS } from "@/lib/hybrid/sim/world";
import { signGroups, signLines } from "@/lib/hybrid/sign";
import { appStatuses, simLotToApp } from "@/lib/hybrid/sim/appLot";
import { along, DRIVE_SPEED, pathLength, planArrivals } from "@/lib/hybrid/sim/driveDemo";

const Guide3D = lazy(() => import("@/components/SmartPark/Guide3D"));

// /drive: one arrival, three drivers side by side, seen from behind the car.
// Same simulated lot at the same moment: with the SmartPark app, with only the
// entrance sign, with nothing. ?n=250 ?seed=3 ?t=3600 (simulated seconds after
// 8:00) ?speed=2 (playback). Everything here is SIMULATED.

const q = () => new URLSearchParams(typeof window === "undefined" ? "" : window.location.search);
const PAINT = ["#d1d5db", "#f3f4f6", "#1f2937", "#6b7280", "#9ca3af", "#1e3a8a", "#7f1d1d", "#e5e7eb", "#374151"];
const paint = (id) => { let h = 0; for (let i = 0; i < id.length; i += 1) h = (h * 31 + id.charCodeAt(i)) >>> 0; return PAINT[h % PAINT.length]; };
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
    return { world, lot, appLot, lines, plans, parked, known, plain, stallById, occupancy, clock: world.now };
  }, [n, seed, t]);
}

const KINDS = [
  { key: "app", title: "With the SmartPark app", tone: "text-sky-300", ring: "border-sky-500/60" },
  { key: "sign", title: "Entrance screen only", tone: "text-emerald-300", ring: "border-emerald-500/60" },
  { key: "none", title: "No help", tone: "text-amber-300", ring: "border-amber-500/60" },
];

function Pane({ kind, scene, plan, elapsed }) {
  const { appLot, parked, known, plain, stallById, lines } = scene;
  const total = plan ? pathLength(plan.path) : 0;
  const d = Math.min(total, elapsed * DRIVE_SPEED);
  const done = plan && d >= total;
  const p = plan ? along(plan.path, d) : null;
  const ego = p ? appLot.toApp(p) : null;
  const heading = p ? p.heading + (appLot.turned ? Math.PI : 0) : 0;
  const cars = useMemo(() => {
    const list = parked.filter((c) => !(done && c.key === plan?.space?.id));
    if (ego) list.push({ key: "you", x: ego.x, y: ego.y, heading, color: "#60a5fa", you: true });
    return list;
  }, [parked, ego?.x, ego?.y, heading, done, plan]);
  const route = useMemo(() => (kind.key === "app" && plan ? plan.path.map(appLot.toApp) : []), [kind.key, plan, appLot]);
  const target = kind.key === "app" && plan ? stallById.get(plan.space.id) : null;
  const guidance = ego ? { route, target, driver: { vehicle_id: "you", ground: ego, heading, remaining: Math.max(0, total - d) } } : null;
  const event = plan ? [...plan.events].reverse().find((e) => e.at <= d + 0.01) : null;
  const seconds = plan ? Math.min(plan.seconds, elapsed) : 0;

  return (
    <div className={`relative flex-1 min-h-0 min-w-0 border ${kind.ring} rounded-xl overflow-hidden bg-[#0a0f14]`}>
      <div className="absolute inset-0">
        <Suspense fallback={<div className="p-4 text-white/60">Loading the 3D lot…</div>}>
          <Guide3D lot={appLot} features={null} scene={null} rect={null} statuses={kind.key === "app" ? known : plain} cars={cars} tracks={[]}
            guidance={guidance} theme="dark" mode="driver" />
        </Suspense>
      </div>
      <div className="absolute left-0 right-0 top-0 p-3 bg-gradient-to-b from-black/80 to-transparent pointer-events-none">
        <div className="flex items-baseline justify-between gap-2">
          <div className={`font-extrabold text-lg ${kind.tone}`}>{kind.title}</div>
          <div className="font-black text-3xl tabular-nums text-white">{mmss(seconds)}</div>
        </div>
        <div className="text-sm text-white/85 mt-1 min-h-[2.5em]">{plan ? event?.text : "No free space found"}</div>
      </div>
      {kind.key === "sign" && elapsed < 20 && (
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
        <div className="absolute left-3 right-3 bottom-3 rounded-lg bg-black/75 p-3 text-white pointer-events-none">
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
  const scene = useScene({ n, seed, t });
  const [elapsed, setElapsed] = useState(0);
  const [run, setRun] = useState(0);
  const longest = Math.max(...["app", "sign", "none"].map((k) => scene.plans[k]?.seconds || 0));
  useEffect(() => {
    let raf, start = null;
    const tick = (now) => {
      if (start === null) start = now;
      const e = ((now - start) / 1000) * speed - 2; // two seconds at the gate first
      setElapsed(Math.max(0, e));
      if (e < longest + 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [speed, longest, run]);

  return (
    <div className="h-screen w-full bg-[#05080c] text-white flex flex-col p-2 gap-2" style={{ fontFamily: "Inter, system-ui, sans-serif" }}>
      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
        <div className="text-sm text-white/80">
          <span className="font-bold text-white">Same lot, same moment, three drivers.</span> {scene.lot.n} spaces, {Math.round(scene.occupancy * 100)}% full, heading to the {scene.lot.dests[0].id.toLowerCase()} (top of the view).
        </div>
        <button type="button" onClick={() => { setElapsed(0); setRun((r) => r + 1); }} className="rounded-md bg-white/10 hover:bg-white/20 px-3 py-1 text-sm font-semibold">Replay</button>
      </div>
      <div className="flex-1 min-h-0 flex flex-col lg:flex-row gap-2">
        {KINDS.map((k) => <Pane key={k.key} kind={k} scene={scene} plan={scene.plans[k.key]} elapsed={elapsed} />)}
      </div>
      <div className="px-1 text-[11px] leading-snug text-white/55">
        SIMULATED: one arrival in a simulated lot at the morning peak (3 PTZ cameras on existing 10 m light poles + entrance/exit cameras), played at {speed}× speed.
        Without the app, drivers try rows nearest the door first and miss a free space 8% of the time (the simulator&apos;s rules). The app view shows what the system believes; cars are where they really are.
        Over many simulated peak arrivals (250 spaces): app drivers searched 45 s on average, others 82 s. The screen-only case has not been measured over many runs yet.
      </div>
    </div>
  );
}
