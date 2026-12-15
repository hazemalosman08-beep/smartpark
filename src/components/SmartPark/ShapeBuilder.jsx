import React, { useMemo, useRef, useState } from "react";
import { Copy, FlipVertical2, Trash2 } from "lucide-react";
import { autoRows, buildInShape, shapeFrame, shapePlanToMetres } from "@/lib/vision/lotBuilder";

const field = "w-full rounded-md border border-neutral-700 bg-neutral-900 px-2.5 py-1.5 text-sm text-white focus:border-brand-400 focus:outline-none";
const btn = "rounded-lg px-2.5 py-1.5 text-xs text-neutral-200 ring-1 ring-white/15 hover:bg-white/5";
const r1 = (v) => Math.round(v * 10) / 10;
const letter = (i) => (i < 26 ? String.fromCharCode(65 + i) : `${String.fromCharCode(64 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`);

/**
 * Build a lot inside its real outline from the map. The shape is filled with
 * rows to start; then staff work row by row: drag a row to move it, drag its
 * white end to make it longer or shorter, or type how many spaces it has;
 * flip, copy or delete it; add rows. Built this way the lot sits exactly on
 * the map lot.
 */
export default function ShapeBuilder({ shape, initial = null, onBuild, onClose }) {
  const [turn, setTurn] = useState(initial?.turn ?? 0);
  const [width, setWidth] = useState(String(initial?.width ?? 2.6));
  const [depth, setDepth] = useState(String(initial?.depth ?? 5.2));
  const [lane, setLane] = useState(String(initial?.lane ?? 7));
  const [accessible, setAccessible] = useState(String(initial?.accessible ?? 2));
  const [entrance, setEntrance] = useState(initial?.entrance || null);
  const sizes = { width: Number(width) || 2.6, depth: Number(depth) || 5.2, lane: Number(lane) || 7 };
  const [rows, setRows] = useState(() => initial?.rows || autoRows({ shape, turn: initial?.turn ?? 0, ...sizes }));
  const [selected, setSelected] = useState(null);
  const [placing, setPlacing] = useState(false);
  const cal = useMemo(() => buildInShape({ shape, turn, rows, ...sizes, entrance, accessible: Number(accessible) || 0 }),
    [shape, turn, JSON.stringify(rows), width, depth, lane, JSON.stringify(entrance), accessible]);
  const hb = cal?.handBuilt;
  const frame = useMemo(() => shapeFrame(shape, turn), [shape, turn]);
  const refill = (t = turn) => { setTurn(t); setRows(autoRows({ shape, turn: t, ...sizes })); setSelected(null); };

  // Rows in the order they are lettered (top to bottom, then left to right).
  const order = [...rows].sort((a, b) => a.v - b.v || a.u - b.u);
  const name = (r) => `Row ${letter(order.indexOf(r))}`;
  const edit = (id, fn) => setRows((all) => all.map((r) => (r.id === id ? { ...r, ...fn(r) } : r)));
  const newId = () => `r${Date.now().toString(36)}${Math.floor(Math.random() * 1e3)}`;
  const copyRow = (r) => { const id = newId(); setRows((all) => [...all, { ...r, id, v: r1(r.v + r.dir * (sizes.depth + 0.5)), dir: -r.dir }]); setSelected(id); };
  const addRow = () => {
    if (!frame) return;
    const id = newId();
    setRows((all) => [...all, { id, u: r1(frame.minX + frame.W * 0.3), v: r1(frame.minY + frame.H / 2), n: 10, dir: 1 }]);
    setSelected(id);
  };
  const removeRow = (id) => { setRows((all) => all.filter((r) => r.id !== id)); setSelected(null); };

  // The preview is drawn in the plan's own metres: u right, v down.
  const W = frame?.W || 100, H = frame?.H || 100, x0 = frame?.minX || 0, y0 = frame?.minY || 0;
  const pt = (p) => `${(p.x / 100) * W},${(p.y / 100) * H}`;
  const at = (p) => ({ x: (p.x / 100) * W, y: (p.y / 100) * H });
  const pad = Math.max(W, H) * 0.02;
  const dot = Math.max(W, H) * 0.012;
  const svgRef = useRef(null);
  const drag = useRef(null);
  const local = (e) => {
    const r = svgRef.current.getBoundingClientRect();
    return { x: ((e.clientX - r.left) / r.width) * (W + 2 * pad) - pad, y: ((e.clientY - r.top) / r.height) * (H + 2 * pad) - pad };
  };
  const start = (e, kind, row) => {
    e.stopPropagation();
    if (placing) { place(e); return; }
    setSelected(row.id);
    svgRef.current.setPointerCapture?.(e.pointerId);
    drag.current = { kind, row, from: local(e) };
  };
  const move = (e) => {
    const d = drag.current;
    if (!d) return;
    const p = local(e), du = p.x - d.from.x, dv = p.y - d.from.y;
    if (d.kind === "move") edit(d.row.id, () => ({ u: r1(d.row.u + du), v: r1(d.row.v + dv) }));
    else edit(d.row.id, () => ({ n: Math.max(1, Math.min(200, Math.round((d.row.n * sizes.width + du) / sizes.width))) }));
  };
  const end = () => { drag.current = null; };
  const place = (e) => {
    const p = local(e);
    setEntrance((() => { const m = shapePlanToMetres({ x: (p.x / W) * 100, y: (p.y / H) * 100 }, { frame, angle: frame.angle }); return { x: r1(m.x), y: r1(m.y) }; })());
    setPlacing(false);
  };
  const sel = rows.find((r) => r.id === selected) || null;
  const selEnd = sel ? { x: sel.u + sel.n * sizes.width - x0, y: sel.v + (sel.dir * sizes.depth) / 2 - y0 } : null;
  const nudge = (du, dv) => sel && edit(sel.id, (r) => ({ u: r1(r.u + du), v: r1(r.v + dv) }));
  const total = cal ? cal.stalls.length : 0;

  return (
    <div className="mt-3 grid gap-4 md:grid-cols-[280px_minmax(0,1fr)]">
      <div className="flex flex-col gap-3 text-sm">
        <p className="text-[11px] text-neutral-400">The dashed line is the lot from the map. Drag a row to move it, drag its white end to make it longer or shorter, or type how many spaces each row has.</p>
        <fieldset className="flex flex-col gap-1.5 rounded-lg p-2.5 ring-1 ring-white/10">
          <legend className="text-xs font-semibold text-neutral-200">Rows of spaces</legend>
          {order.map((r) => (
            <div key={r.id} className={`flex items-center gap-1.5 rounded-md p-1 ${r.id === selected ? "bg-amber-400/10 ring-1 ring-amber-300/40" : ""}`}>
              <button type="button" onClick={() => setSelected(r.id)} className="w-14 shrink-0 text-left text-xs text-neutral-300">{name(r)}</button>
              <input type="number" min={1} max={200} value={r.n} onFocus={() => setSelected(r.id)} onChange={(e) => edit(r.id, () => ({ n: Math.max(1, Math.min(200, Number(e.target.value) || 1)) }))}
                className={field} aria-label={`Spaces in ${name(r)}`} />
              <button type="button" onClick={() => edit(r.id, (x) => ({ v: r1(x.v + x.dir * sizes.depth), dir: -x.dir }))} aria-label={`Flip ${name(r)}`} title="Flip (face the other lane)" className="shrink-0 rounded p-1 text-neutral-400 hover:text-white"><FlipVertical2 className="h-3.5 w-3.5" /></button>
              <button type="button" onClick={() => copyRow(r)} aria-label={`Copy ${name(r)}`} title="Copy (back to back)" className="shrink-0 rounded p-1 text-neutral-400 hover:text-white"><Copy className="h-3.5 w-3.5" /></button>
              <button type="button" onClick={() => removeRow(r.id)} aria-label={`Delete ${name(r)}`} title="Delete" className="shrink-0 rounded p-1 text-neutral-400 hover:text-red-300"><Trash2 className="h-3.5 w-3.5" /></button>
            </div>
          ))}
          <div className="mt-1 flex flex-wrap gap-2">
            <button type="button" onClick={addRow} className={btn}>+ Add a row</button>
            <button type="button" onClick={() => refill()} className={btn}>Fill the lot again</button>
          </div>
          {sel && (
            <div className="mt-1 flex items-center gap-1 text-xs text-neutral-400">
              Move {name(sel)}:
              {[["←", -0.5, 0], ["→", 0.5, 0], ["↑", 0, -0.5], ["↓", 0, 0.5]].map(([t, du, dv]) => (
                <button key={t} type="button" onClick={() => nudge(du, dv)} className="rounded px-2 py-0.5 text-neutral-200 ring-1 ring-white/15 hover:bg-white/5" aria-label={`Move ${name(sel)} ${t}`}>{t}</button>
              ))}
            </div>
          )}
        </fieldset>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-neutral-400">Which way the rows run: {turn > 0 ? "+" : ""}{turn}° (fills the lot again)</span>
          <input type="range" min={-90} max={90} step={1} value={turn} onChange={(e) => refill(Number(e.target.value))} aria-label="Which way the rows run" />
        </label>
        <div className="grid grid-cols-3 gap-2">
          {[["Space width (m)", width, setWidth, 2.2, 3.5, 0.1], ["Space length (m)", depth, setDepth, 4.2, 6.5, 0.1], ["Lane width (m)", lane, setLane, 3.5, 10, 0.5]].map(([label, v, set, min, max, step]) => (
            <label key={label} className="flex flex-col gap-1">
              <span className="text-xs text-neutral-400">{label}</span>
              <input type="number" min={min} max={max} step={step} value={v} onChange={(e) => set(e.target.value)} className={field} />
            </label>
          ))}
        </div>
        <label className="flex flex-col gap-1">
          <span className="text-xs text-neutral-400">Accessible ♿ spaces (nearest the building)</span>
          <input type="number" min={0} max={40} value={accessible} onChange={(e) => setAccessible(e.target.value)} className={field} />
        </label>
        <button type="button" onClick={() => setPlacing((v) => !v)} className={`self-start rounded-lg px-3 py-1.5 text-xs ring-1 ${placing ? "bg-amber-400/15 text-amber-100 ring-amber-300/50" : "text-neutral-200 ring-white/15 hover:bg-white/5"}`}>{placing ? "Tap where cars drive in… (cancel)" : "Place the entrance"}</button>
      </div>
      <div className="order-first flex flex-col gap-2 md:order-none">
        <div className="overflow-hidden rounded-xl bg-[#121a27] ring-1 ring-white/10">
          {frame ? (
            <svg ref={svgRef} viewBox={`${-pad} ${-pad} ${W + 2 * pad} ${H + 2 * pad}`} className="block w-full select-none" aria-label="Preview of the lot in its shape"
              onPointerDown={(e) => { if (placing) place(e); else setSelected(null); }} onPointerMove={move} onPointerUp={end} onPointerCancel={end}
              style={{ aspectRatio: String((W + 2 * pad) / (H + 2 * pad)), cursor: placing ? "crosshair" : undefined, touchAction: "none" }}>
              {hb?.outline && <polygon points={hb.outline.map(pt).join(" ")} fill="#1c2636" stroke="#e2e8f0" strokeWidth="1.5" strokeDasharray="4 3" vectorEffect="non-scaling-stroke" />}
              {(hb?.holes || []).map((h, i) => <polygon key={`h${i}`} points={h.map(pt).join(" ")} fill="#121a27" stroke="#94a3b8" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
              {(cal?.footprints || []).map((f) => <polygon key={f.id} points={f.points.map(pt).join(" ")} fill="#3b4756" stroke="#93a4b8" strokeWidth="1" vectorEffect="non-scaling-stroke" />)}
              {(cal?.lanes || []).map((l) => <polyline key={l.id} points={l.points.map(pt).join(" ")} fill="none" stroke="#2f76f6" strokeOpacity="0.4" strokeWidth={sizes.lane * 0.7} strokeLinecap="round" pointerEvents="none" />)}
              {(cal?.stalls || []).map((s) => {
                const row = rows.find((r) => r.id === s.rowId);
                const on = s.rowId === selected;
                return <polygon key={s.id} points={s.poly.map(pt).join(" ")} onPointerDown={(e) => row && start(e, "move", row)} style={{ cursor: "move" }}
                  fill={s.outside ? "rgba(239,68,68,0.55)" : s.kind === "accessible" ? "rgba(59,130,246,0.55)" : on ? "rgba(251,191,36,0.55)" : "rgba(34,197,94,0.45)"}
                  stroke="#fff" strokeOpacity="0.8" strokeWidth="0.8" vectorEffect="non-scaling-stroke" />;
              })}
              {selEnd && (
                <g style={{ cursor: "ew-resize" }} onPointerDown={(e) => start(e, "stretch", sel)}>
                  <circle cx={selEnd.x} cy={selEnd.y} r={dot * 3} fill="transparent" />
                  <circle cx={selEnd.x} cy={selEnd.y} r={dot * 1.2} fill="#fff" stroke="#0e1524" strokeWidth="1" vectorEffect="non-scaling-stroke" />
                </g>
              )}
              {cal?.entrance && <circle cx={at(cal.entrance).x} cy={at(cal.entrance).y} r={dot * 1.3} fill="#f8fafc" stroke="#2f76f6" strokeWidth="2" vectorEffect="non-scaling-stroke" pointerEvents="none" />}
              {cal?.building && <circle cx={at(cal.building).x} cy={at(cal.building).y} r={dot * 1.2} fill="#f59e0b" stroke="#fff" strokeWidth="1" vectorEffect="non-scaling-stroke" pointerEvents="none" />}
            </svg>
          ) : <p className="p-6 text-center text-sm text-neutral-400">This lot has no outline on the map. Use “By counting rows”.</p>}
        </div>
        <p className="text-xs text-neutral-400">
          {cal ? <>{total} spaces in {rows.length} rows{hb.outside ? <> · <span className="text-red-300">{hb.outside} stick out of the lot (red)</span></> : null} · <span className="text-amber-300">yellow</span> = the row you picked, <span className="text-blue-300">blue</span> = accessible, white dot = entrance, orange dot = {cal.building?.name || "building"} door</> : "Add a row to start."}
        </p>
        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-lg px-3 py-2 text-sm text-neutral-200 ring-1 ring-white/15 hover:bg-white/5">Cancel</button>
          <button type="button" disabled={!cal} onClick={() => onBuild(cal)} className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-400 disabled:opacity-40">Build this lot</button>
        </div>
      </div>
    </div>
  );
}
