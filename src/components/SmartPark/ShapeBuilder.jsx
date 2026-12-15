import React, { useMemo, useRef, useState } from "react";
import { buildInShape, shapePlanToMetres } from "@/lib/vision/lotBuilder";

const field = "w-full rounded-md border border-neutral-700 bg-neutral-900 px-2.5 py-1.5 text-sm text-white focus:border-brand-400 focus:outline-none";
const r1 = (v) => Math.round(v * 10) / 10;

/**
 * "Build it inside the lot's shape": the lot's real outline from the map,
 * filled with rows of spaces that staff steer: which way the rows run, where
 * the lanes are, the space and lane sizes. Tap a space to take it out (an
 * island, a tree, a dumpster); tap the gap again to put it back. Built this
 * way the lot sits exactly on the map lot.
 */
export default function ShapeBuilder({ shape, initial = null, onBuild, onClose }) {
  const [turn, setTurn] = useState(initial?.turn ?? 0);
  const [shift, setShift] = useState(initial?.shift ?? null); // null: where most fit
  const [width, setWidth] = useState(String(initial?.width ?? 2.6));
  const [depth, setDepth] = useState(String(initial?.depth ?? 5.2));
  const [lane, setLane] = useState(String(initial?.lane ?? 7));
  const [accessible, setAccessible] = useState(String(initial?.accessible ?? 2));
  const [removed, setRemoved] = useState(initial?.removed || []);
  const [entrance, setEntrance] = useState(initial?.entrance || null);
  const [placing, setPlacing] = useState(false);
  const opts = { shape, turn, shift, width: Number(width), depth: Number(depth), lane: Number(lane), removed, entrance, accessible: Number(accessible) || 0 };
  const cal = useMemo(() => buildInShape(opts), [shape, JSON.stringify({ ...opts, shape: undefined })]);
  const hb = cal?.handBuilt;
  const module = 2 * (Number(depth) || 5.2) + (Number(lane) || 7);

  // Remember the last good frame, so the preview doesn't jump while a number is typed.
  const last = useRef(null);
  if (hb) last.current = hb;
  const frame = (hb || last.current)?.frame;
  const W = frame?.W || 100, H = frame?.H || 100;
  const pt = (p) => `${(p.x / 100) * W},${(p.y / 100) * H}`;
  const at = (p) => ({ x: (p.x / 100) * W, y: (p.y / 100) * H });
  const pad = Math.max(W, H) * 0.03;
  const dot = Math.max(W, H) * 0.012;
  const svgRef = useRef(null);
  const toMetres = (e) => {
    const r = svgRef.current.getBoundingClientRect();
    const x = ((e.clientX - r.left) / r.width) * (W + 2 * pad) - pad, y = ((e.clientY - r.top) / r.height) * (H + 2 * pad) - pad;
    return shapePlanToMetres({ x: (x / W) * 100, y: (y / H) * 100 }, hb || last.current);
  };
  const tap = (e) => {
    if (!frame) return;
    const m = toMetres(e);
    if (placing) { setEntrance({ x: r1(m.x), y: r1(m.y) }); setPlacing(false); return; }
    // A space taken out earlier, near the tap: put it back.
    const back = removed.findIndex((q) => Math.hypot(q.x - m.x, q.y - m.y) < (Number(width) || 2.6) * 0.7);
    if (back >= 0) setRemoved(removed.filter((_, i) => i !== back));
  };
  const takeOut = (e, st) => {
    e.stopPropagation();
    if (placing) { tap(e); return; }
    const c = st.poly.reduce((a, q) => ({ x: a.x + q.x / 4, y: a.y + q.y / 4 }), { x: 0, y: 0 });
    const m = shapePlanToMetres(c, hb);
    setRemoved([...removed, { x: r1(m.x), y: r1(m.y) }]);
  };
  const num = (label, value, set, min, max, step) => (
    <label className="flex flex-col gap-1">
      <span className="text-xs text-neutral-400">{label}</span>
      <input type="number" min={min} max={max} step={step} value={value} onChange={(e) => set(e.target.value)} className={field} />
    </label>
  );

  return (
    <div className="mt-3 grid gap-4 md:grid-cols-[270px_minmax(0,1fr)]">
      <div className="flex flex-col gap-3 text-sm">
        <p className="text-[11px] text-neutral-400">The lot&apos;s outline comes from the map. Rows of spaces are laid inside it; turn and slide them until they match the painted lines.</p>
        <fieldset className="flex flex-col gap-2 rounded-lg p-2.5 ring-1 ring-white/10">
          <legend className="text-xs font-semibold text-neutral-200">Rows</legend>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-neutral-400">Turn the rows: {turn > 0 ? "+" : ""}{turn}°</span>
            <input type="range" min={-90} max={90} step={1} value={turn} onChange={(e) => setTurn(Number(e.target.value))} aria-label="Turn the rows" />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" onClick={() => setTurn((t) => (t >= 0 ? t - 90 : t + 90))} className="rounded-lg px-2.5 py-1 text-xs text-neutral-200 ring-1 ring-white/15 hover:bg-white/5">Turn 90°</button>
            {turn !== 0 && <button type="button" onClick={() => setTurn(0)} className="rounded-lg px-2.5 py-1 text-xs text-neutral-300 ring-1 ring-white/15 hover:bg-white/5">Along the long side</button>}
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-xs text-neutral-400">Slide the rows across: {shift === null ? "where most fit" : `${r1(shift)} m`}</span>
            <input type="range" min={0} max={r1(module)} step={0.1} value={shift ?? 0} onChange={(e) => setShift(Number(e.target.value))} aria-label="Slide the rows across" />
          </label>
          {shift !== null && <button type="button" onClick={() => setShift(null)} className="self-start rounded-lg px-2.5 py-1 text-xs text-neutral-300 ring-1 ring-white/15 hover:bg-white/5">Where most fit</button>}
        </fieldset>
        <div className="grid grid-cols-3 gap-2">
          {num("Space width (m)", width, setWidth, 2.2, 3.5, 0.1)}
          {num("Space length (m)", depth, setDepth, 4.2, 6.5, 0.1)}
          {num("Lane width (m)", lane, setLane, 3.5, 10, 0.5)}
        </div>
        {num("Accessible ♿ spaces (nearest the building)", accessible, setAccessible, 0, 40, 1)}
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => setPlacing((v) => !v)} className={`rounded-lg px-3 py-1.5 text-xs ring-1 ${placing ? "bg-amber-400/15 text-amber-100 ring-amber-300/50" : "text-neutral-200 ring-white/15 hover:bg-white/5"}`}>{placing ? "Tap where cars drive in… (cancel)" : "Place the entrance"}</button>
          {removed.length > 0 && <button type="button" onClick={() => setRemoved([])} className="rounded-lg px-3 py-1.5 text-xs text-neutral-300 ring-1 ring-white/15 hover:bg-white/5">Put back {removed.length} removed</button>}
        </div>
        <p className="text-[11px] text-neutral-400">Tap a space on the preview to take it out (an island, a tree); tap the gap to put it back.</p>
      </div>
      <div className="flex flex-col gap-2">
        <div className="overflow-hidden rounded-xl bg-[#121a27] ring-1 ring-white/10">
          {frame ? (
            <svg ref={svgRef} viewBox={`${-pad} ${-pad} ${W + 2 * pad} ${H + 2 * pad}`} className="block w-full select-none" aria-label="Preview of the lot in its shape"
              onPointerDown={tap} style={{ aspectRatio: String((W + 2 * pad) / (H + 2 * pad)), cursor: placing ? "crosshair" : undefined, opacity: cal ? 1 : 0.4 }}>
              {hb?.outline && <polygon points={hb.outline.map(pt).join(" ")} fill="#1c2636" stroke="#e2e8f0" strokeWidth="1.5" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />}
              {(hb?.holes || []).map((h, i) => <polygon key={`h${i}`} points={h.map(pt).join(" ")} fill="#121a27" stroke="#94a3b8" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
              {(cal?.footprints || []).map((f) => <polygon key={f.id} points={f.points.map(pt).join(" ")} fill="#3b4756" stroke="#93a4b8" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
              {(cal?.lanes || []).map((l) => <polyline key={l.id} points={l.points.map(pt).join(" ")} fill="none" stroke="#2f76f6" strokeOpacity="0.5" strokeWidth="5" strokeLinecap="round" />)}
              {(cal?.stalls || []).map((s) => <polygon key={s.id} points={s.poly.map(pt).join(" ")} onPointerDown={(e) => takeOut(e, s)} style={{ cursor: "pointer" }}
                fill={s.kind === "accessible" ? "rgba(59,130,246,0.55)" : "rgba(34,197,94,0.45)"} stroke="#fff" strokeOpacity="0.8" strokeWidth="0.8" vectorEffect="non-scaling-stroke" />)}
              {cal?.entrance && <circle cx={at(cal.entrance).x} cy={at(cal.entrance).y} r={dot * 1.3} fill="#f8fafc" stroke="#0e1524" strokeWidth="1" vectorEffect="non-scaling-stroke" pointerEvents="none" />}
              {cal?.building && <circle cx={at(cal.building).x} cy={at(cal.building).y} r={dot * 1.2} fill="#f59e0b" stroke="#fff" strokeWidth="1" vectorEffect="non-scaling-stroke" pointerEvents="none" />}
            </svg>
          ) : <p className="p-6 text-center text-sm text-neutral-400">No spaces fit with these sizes. Try smaller spaces or lanes, or turn the rows.</p>}
        </div>
        <p className="text-xs text-neutral-400">
          {cal ? <>{cal.stalls.length} spaces inside the outline · about {hb.widthM} × {hb.lengthM} m · <span className="text-white">white dot</span> = entrance, <span className="text-amber-300">orange dot</span> = {cal.building?.name || "building"} door, <span className="text-blue-300">blue</span> = accessible. An estimate from the map outline: check it against the painted lines.</> : null}
        </p>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-lg px-3 py-2 text-sm text-neutral-200 ring-1 ring-white/15 hover:bg-white/5">Cancel</button>
          <button type="button" disabled={!cal} onClick={() => onBuild(cal)} className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-400 disabled:opacity-40">Build this lot</button>
        </div>
      </div>
    </div>
  );
}
