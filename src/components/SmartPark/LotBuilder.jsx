import React, { useMemo, useRef, useState } from "react";
import { X } from "lucide-react";
import { buildLot, MOSQUE_PRESET } from "@/lib/vision/lotBuilder";
import ShapeBuilder from "./ShapeBuilder";

const field = "w-full rounded-md border border-neutral-700 bg-neutral-900 px-2.5 py-1.5 text-sm text-white focus:border-brand-400 focus:outline-none";
const MIN_SIDE = 3; // metres: the smallest building side

// Builder metres <-> preview metres (the preview is the plan, flipped as set).
const toDisp = (p, f) => { const u = p.x - f.minX, v = p.y - f.minY; return { x: f.flipX ? f.W - u : u, y: f.flipY ? f.H - v : v }; };
const fromDisp = (d, f) => ({ x: (f.flipX ? f.W - d.x : d.x) + f.minX, y: (f.flipY ? f.H - d.y : d.y) + f.minY });
const round = (p) => ({ x: Math.round(p.x * 10) / 10, y: Math.round(p.y * 10) / 10 });
const centre = (pts) => ({ x: pts.reduce((t, p) => t + p.x, 0) / pts.length, y: pts.reduce((t, p) => t + p.y, 0) / pts.length });

/**
 * "Build a lot by hand": how many rows, how many spaces in each, where the
 * entrance is, and the buildings around the lot (drag them on the preview,
 * resize them by the corner, name them; drag the orange door). A preview
 * updates as you go; Build makes it the lot plan (with the guided route).
 */
export default function LotBuilder({ onBuild, onClose, initial = null, lotName = "", shape = null }) {
  // A lot picked on the map has its real outline: build inside it (or by row counts, as before).
  const [inShape, setInShape] = useState(Boolean(shape) && (!initial || Boolean(initial.inShape)));
  // Lots side by side: each with its own rows; stretch spreads shorter rows over the full width.
  const [sections, setSections] = useState(() => (initial?.sections || [{ counts: [12, 12, 10], stretch: false }]).map((sec) => ({ rows: sec.counts.map(String), stretch: Boolean(sec.stretch) })));
  const [buildingSide, setBuildingSide] = useState(initial?.buildingSide || "bottom");
  const [entranceSide, setEntranceSide] = useState(initial?.entranceSide || "left");
  const [accessible, setAccessible] = useState(String(initial?.accessible ?? 2));
  const [buildingName, setBuildingName] = useState(initial?.buildingName || "Main building");
  // null: one building below the first lot, placed automatically.
  const [buildings, setBuildings] = useState(initial?.buildings || null);
  const [door, setDoor] = useState(initial?.door || null); // null: automatic
  // Ways into the lot, in metres (null: one, at the end of the side road).
  const [entrances, setEntrances] = useState(initial?.entrances || null);
  const [selected, setSelected] = useState(null);
  const options = { sections: sections.map((sec) => ({ counts: sec.rows, stretch: sec.stretch })), buildingSide, entranceSide, accessible: Number(accessible) || 0, buildingName, buildings, door, entrances };
  const cal = useMemo(() => buildLot(options), [JSON.stringify(options)]);
  const editSection = (k, f) => setSections((all) => all.map((sec, j) => (j === k ? f(sec) : sec)));
  const setCount = (k, n) => editSection(k, (sec) => ({ ...sec, rows: Array.from({ length: n }, (_, i) => sec.rows[i] ?? sec.rows[sec.rows.length - 1] ?? "10") }));
  // Row letters run on across the lots (A, B, C in the first, D... in the next).
  const firstRow = (k) => sections.slice(0, k).reduce((t, sec) => t + sec.rows.length, 0);
  const applyPreset = (p) => {
    setSections((p.sections || [{ counts: p.counts, stretch: false }]).map((sec) => ({ rows: sec.counts.map(String), stretch: Boolean(sec.stretch) }))); setBuildingSide(p.buildingSide); setEntranceSide(p.entranceSide);
    setAccessible(String(p.accessible)); setBuildingName(p.buildingName); setBuildings(p.buildings || null); setDoor(null); setEntrances(p.entrances || null); setSelected(null);
  };

  const hb = cal?.handBuilt;
  const frame = hb?.frame;
  // The buildings as drawn now; the first time one is moved, added or
  // removed, the automatic building becomes an ordinary one.
  const drawn = hb ? hb.drawn : (buildings || []);
  const explicit = () => buildings || (hb ? hb.drawn.map((b) => ({ id: b.id, name: b.name || buildingName, points: b.points })) : []);
  const changeBuildings = (fn) => setBuildings(fn(explicit()));
  const addBuilding = () => {
    if (!hb) return;
    // Below the lots, near the far corner; then drag it where it belongs.
    const lotRight = frame.minX + frame.W - 25, lotBottom = Math.max(...hb.drawn.flatMap((b) => b.points.map((p) => p.y)), 0) + 4;
    const id = `b${Date.now().toString(36)}`;
    const n = explicit().length + 1;
    changeBuildings((list) => [...list, { id, name: `Building ${n}`, points: [{ x: lotRight, y: lotBottom }, { x: lotRight + 20, y: lotBottom }, { x: lotRight + 20, y: lotBottom + 12 }, { x: lotRight, y: lotBottom + 12 }] }]);
    setSelected(id);
  };
  const renameBuilding = (i, name) => {
    if (!buildings) { setBuildingName(name); return; } // the automatic one
    setBuildings((list) => list.map((b, j) => (j === i ? { ...b, name } : b)));
    if (i === 0) setBuildingName(name);
  };
  // Entrances: the automatic one becomes an ordinary one the first time one is added or moved.
  const gates = () => entrances || (hb?.entranceAt ? [hb.entranceAt] : []);
  // "+ Add an entrance", then a tap on the preview where cars drive in.
  const [placingGate, setPlacingGate] = useState(false);
  const addEntrance = () => { if (hb) setPlacingGate((v) => !v); };
  const placeGate = (e) => {
    if (!placingGate || !frame) return false;
    setEntrances([...gates(), round(fromDisp(pointer(e), frame))]);
    setPlacingGate(false);
    return true;
  };
  const removeEntrance = (i) => { const g = gates().filter((_, j) => j !== i); setEntrances(g.length ? g : null); };
  const removeBuilding = (i) => { changeBuildings((list) => list.filter((_, j) => j !== i)); if (i === 0) setDoor(null); setSelected(null); };
  const makeMain = (i) => {
    changeBuildings((list) => [list[i], ...list.filter((_, j) => j !== i)]);
    setBuildingName(explicit()[i].name);
    setDoor(null);
  };

  // Dragging on the preview: a building (move), its corner handle (resize),
  // or the door. Everything is worked out from where the drag started.
  const svgRef = useRef(null);
  const drag = useRef(null);
  const pointer = (e) => {
    const r = svgRef.current.getBoundingClientRect();
    // The preview has a margin (pad) round the plan, so dots on its edge can be grabbed.
    const pd = Math.max(frame.W, frame.H) * 0.04;
    return { x: ((e.clientX - r.left) / r.width) * (frame.W + 2 * pd) - pd, y: ((e.clientY - r.top) / r.height) * (frame.H + 2 * pd) - pd };
  };
  const startDrag = (e, kind, i = 0) => {
    if (!frame) return;
    e.stopPropagation();
    if (placeGate(e)) return; // placing an entrance: on a building too
    svgRef.current.setPointerCapture?.(e.pointerId);
    const list = explicit();
    if (kind === "entrance") { drag.current = { kind, i, start: pointer(e), frame: { ...frame }, gates: gates() }; return; }
    if (kind !== "door") setSelected(list[i]?.id || null);
    drag.current = { kind, i, start: pointer(e), frame: { ...frame }, list, door: hb.doorAt };
    if (!buildings && kind !== "door") setBuildings(list);
  };
  const moveDrag = (e) => {
    const d = drag.current;
    if (!d) return;
    const p = pointer(e);
    const f = d.frame;
    if (d.kind === "door") { setDoor(round(fromDisp(p, f))); return; }
    if (d.kind === "entrance") { setEntrances(d.gates.map((g, j) => (j === d.i ? round(fromDisp(p, f)) : g))); return; }
    const b = d.list[d.i];
    if (!b) return;
    const disp = b.points.map((q) => toDisp(q, f));
    let next;
    if (d.kind === "move") {
      next = disp.map((q) => ({ x: q.x + p.x - d.start.x, y: q.y + p.y - d.start.y }));
    } else {
      const xs = disp.map((q) => q.x), ys = disp.map((q) => q.y);
      const x0 = Math.min(...xs), y0 = Math.min(...ys), x1 = Math.max(...xs), y1 = Math.max(...ys);
      const sx = Math.max(MIN_SIDE, x1 - x0 + p.x - d.start.x) / Math.max(0.1, x1 - x0);
      const sy = Math.max(MIN_SIDE, y1 - y0 + p.y - d.start.y) / Math.max(0.1, y1 - y0);
      next = disp.map((q) => ({ x: x0 + (q.x - x0) * sx, y: y0 + (q.y - y0) * sy }));
    }
    const points = next.map((q) => round(fromDisp(q, f)));
    setBuildings(d.list.map((x, j) => (j === d.i ? { ...x, points } : x)));
    // The door goes with the main building.
    if (d.i === 0 && d.kind === "move" && door) {
      const dd = { x: p.x - d.start.x, y: p.y - d.start.y };
      const dp = toDisp(d.door, f);
      setDoor(round(fromDisp({ x: dp.x + dd.x, y: dp.y + dd.y }, f)));
    }
  };
  const endDrag = () => { drag.current = null; };

  const total = cal ? cal.stalls.length : 0;
  const W = frame?.W || 100, H = frame?.H || 100;
  const pt = (p) => `${(p.x / 100) * W},${(p.y / 100) * H}`;
  const at = (p) => ({ x: (p.x / 100) * W, y: (p.y / 100) * H });
  const dot = Math.max(W, H) * 0.012;
  const pad = Math.max(W, H) * 0.04;
  const list = buildings || [{ id: "main", name: buildingName, auto: true }];
  const sel = drawn.findIndex((b) => b.id === selected);
  const selBox = sel >= 0 && frame ? (() => {
    const q = drawn[sel].points.map((p) => toDisp(p, frame));
    return { x1: Math.max(...q.map((p) => p.x)), y1: Math.max(...q.map((p) => p.y)) };
  })() : null;
  return (
    <div className="fixed inset-0 z-[60] flex items-end justify-center bg-black/60 p-0 sm:items-center sm:p-4" role="dialog" aria-label="Build a lot by hand">
      <div className="max-h-[92vh] w-full max-w-4xl overflow-auto rounded-t-2xl bg-[#0e1524] p-4 text-white shadow-2xl ring-1 ring-white/10 sm:rounded-2xl">
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold">Build a lot by hand{lotName ? <span className="font-normal text-neutral-400"> · {lotName}</span> : null}</h2>
            <p className="text-xs text-neutral-400">{inShape ? "Rows of spaces laid inside the lot's real outline from the map." : "Count the rows of spaces and how many spaces each row has; add the buildings around the lot and drag them into place."}</p>
          </div>
          <button type="button" onClick={onClose} aria-label="Close" className="rounded-full p-1.5 text-neutral-400 hover:bg-white/5 hover:text-white"><X className="h-4 w-4" /></button>
        </div>
        {shape && (
          <div className="mt-3 inline-flex rounded-full bg-white/5 p-0.5 text-xs ring-1 ring-white/10" role="tablist" aria-label="How to build the lot">
            <button type="button" role="tab" aria-selected={inShape} onClick={() => setInShape(true)} className={`rounded-full px-3 py-1 ${inShape ? "bg-brand-500 font-semibold text-white" : "text-neutral-300"}`}>Inside the lot&apos;s shape</button>
            <button type="button" role="tab" aria-selected={!inShape} onClick={() => setInShape(false)} className={`rounded-full px-3 py-1 ${!inShape ? "bg-brand-500 font-semibold text-white" : "text-neutral-300"}`}>By counting rows</button>
          </div>
        )}
        {inShape ? <ShapeBuilder shape={shape} initial={initial?.inShape || null} onBuild={onBuild} onClose={onClose} /> : (
        <div className="mt-3 grid gap-4 md:grid-cols-[270px_minmax(0,1fr)]">
          <div className="flex flex-col gap-3 text-sm">
            <button type="button" onClick={() => applyPreset(MOSQUE_PRESET)} className="self-start rounded-full px-3 py-1 text-xs font-medium text-brand-200 ring-1 ring-brand-400/40 hover:bg-brand-500/10">Use my mosque&apos;s lots and buildings</button>
            {sections.map((sec, k) => (
              <fieldset key={k} className="flex flex-col gap-2 rounded-lg p-2.5 ring-1 ring-white/10">
                <div className="flex items-center justify-between">
                  <legend className="text-xs font-semibold text-neutral-200">{k === 0 ? "Lot by the building" : `Lot ${k + 1} (to the ${entranceSide === "left" ? "right" : "left"})`}</legend>
                  {sections.length > 1 && <button type="button" onClick={() => setSections((all) => all.filter((_, j) => j !== k))} className="text-xs text-neutral-400 hover:text-red-300">Remove</button>}
                </div>
                <label className="flex flex-col gap-1">
                  <span className="text-xs text-neutral-400">Rows of spaces</span>
                  <input type="number" min={1} max={20} value={sec.rows.length} onChange={(e) => setCount(k, Math.max(1, Math.min(20, Number(e.target.value) || 1)))} className={field} aria-label={`Rows of spaces in lot ${k + 1}`} />
                </label>
                <span className="text-xs text-neutral-400">Spaces in each row (farthest from the building first)</span>
                {sec.rows.map((v, i) => (
                  <label key={i} className="flex items-center gap-2">
                    <span className="w-14 text-xs text-neutral-400">Row {String.fromCharCode(65 + firstRow(k) + i)}</span>
                    <input type="number" min={0} max={200} value={v} onChange={(e) => editSection(k, (s0) => ({ ...s0, rows: s0.rows.map((x, j) => (j === i ? e.target.value : x)) }))} className={field} />
                  </label>
                ))}
                <label className="flex items-center gap-2 text-xs text-neutral-300">
                  <input type="checkbox" checked={sec.stretch} onChange={(e) => editSection(k, (s0) => ({ ...s0, stretch: e.target.checked }))} />
                  Shorter rows go all the way across
                </label>
              </fieldset>
            ))}
            <button type="button" onClick={() => setSections((all) => [...all, { rows: ["20", "20"], stretch: false }])} className="self-start rounded-lg px-3 py-1.5 text-xs text-neutral-200 ring-1 ring-white/15 hover:bg-white/5">+ Add another lot next to it</button>
            <div className="grid grid-cols-2 gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-xs text-neutral-400">Main building is</span>
                <select value={buildingSide} onChange={(e) => setBuildingSide(e.target.value)} className={field}><option value="bottom">below the rows</option><option value="top">above the rows</option></select>
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-xs text-neutral-400">Entrance on the</span>
                <select value={entranceSide} onChange={(e) => setEntranceSide(e.target.value)} className={field}><option value="left">left</option><option value="right">right</option></select>
              </label>
            </div>
            <label className="flex flex-col gap-1">
              <span className="text-xs text-neutral-400">Accessible ♿ spaces (nearest the door)</span>
              <input type="number" min={0} max={40} value={accessible} onChange={(e) => setAccessible(e.target.value)} className={field} />
            </label>
            <fieldset className="flex flex-col gap-2 rounded-lg p-2.5 ring-1 ring-white/10">
              <legend className="text-xs font-semibold text-neutral-200">Buildings</legend>
              <p className="text-[11px] text-neutral-400">Drag a building on the preview to move it; drag its white corner to resize it. The first is where people walk to.</p>
              {list.map((b, i) => (
                <div key={b.id} className={`flex items-center gap-1.5 rounded-md p-1 ${b.id === selected ? "bg-amber-400/10 ring-1 ring-amber-300/40" : ""}`}>
                  <input value={b.name} onChange={(e) => renameBuilding(i, e.target.value)} onFocus={() => setSelected(b.id)} maxLength={40} className={field} aria-label={`Name of building ${i + 1}`} />
                  {i === 0
                    ? <span className="shrink-0 rounded bg-amber-400/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">Main</span>
                    : <button type="button" onClick={() => makeMain(i)} className="shrink-0 rounded px-1.5 py-0.5 text-[10px] text-neutral-300 ring-1 ring-white/15 hover:bg-white/5">Make main</button>}
                  <button type="button" onClick={() => removeBuilding(i)} aria-label={`Remove ${b.name || "building"}`} className="shrink-0 rounded p-1 text-neutral-400 hover:text-red-300"><X className="h-3.5 w-3.5" /></button>
                </div>
              ))}
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={addBuilding} className="rounded-lg px-3 py-1.5 text-xs text-neutral-200 ring-1 ring-white/15 hover:bg-white/5">+ Add a building</button>
                {door && <button type="button" onClick={() => setDoor(null)} className="rounded-lg px-3 py-1.5 text-xs text-neutral-300 ring-1 ring-white/15 hover:bg-white/5">Door: back to automatic</button>}
              </div>
            </fieldset>
            <fieldset className="flex flex-col gap-2 rounded-lg p-2 ring-1 ring-white/10">
              <legend className="text-xs font-semibold text-neutral-200">Entrances</legend>
              <p className="text-[11px] text-neutral-400">Every way cars drive into the lot. Drag the numbered white dots on the preview. Drivers are guided from the entrance they arrive at.</p>
              {gates().map((g, i) => (
                <div key={`e${i}`} className="flex items-center gap-1.5 text-sm">
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-white text-[11px] font-bold text-[#0e1524]">{i + 1}</span>
                  <span className="flex-1 text-neutral-200">Entrance {i + 1}{i === 0 ? <span className="ml-1.5 rounded bg-white/10 px-1.5 py-0.5 text-[10px] text-neutral-300">Main</span> : null}</span>
                  {gates().length > 1 && <button type="button" onClick={() => removeEntrance(i)} aria-label={`Remove entrance ${i + 1}`} className="shrink-0 rounded p-1 text-neutral-400 hover:text-red-300"><X className="h-3.5 w-3.5" /></button>}
                </div>
              ))}
              <div className="flex flex-wrap gap-2">
                <button type="button" onClick={addEntrance} className={`rounded-lg px-3 py-1.5 text-xs ring-1 ${placingGate ? "bg-amber-400/15 text-amber-100 ring-amber-300/50" : "text-neutral-200 ring-white/15 hover:bg-white/5"}`}>{placingGate ? "Tap the preview where cars drive in… (cancel)" : "+ Add an entrance"}</button>
                {entrances && <button type="button" onClick={() => setEntrances(null)} className="rounded-lg px-3 py-1.5 text-xs text-neutral-300 ring-1 ring-white/15 hover:bg-white/5">Entrances: back to automatic</button>}
              </div>
            </fieldset>
          </div>
          <div className="flex flex-col gap-2">
            <div className="overflow-hidden rounded-xl bg-[#121a27] ring-1 ring-white/10">
              {cal ? (
                <svg ref={svgRef} viewBox={`${-pad} ${-pad} ${W + 2 * pad} ${H + 2 * pad}`} className="block w-full select-none" aria-label="Preview of the lot"
                  onPointerMove={moveDrag} onPointerUp={endDrag} onPointerCancel={endDrag} onPointerDown={(e) => { if (!placeGate(e)) setSelected(null); }}
                  style={{ aspectRatio: String((W + 2 * pad) / (H + 2 * pad)), cursor: placingGate ? "crosshair" : undefined }}>
                  {cal.lanes.map((l) => <polyline key={l.id} points={l.points.map(pt).join(" ")} fill="none" stroke="#2f76f6" strokeOpacity="0.5" strokeWidth="6" strokeLinecap="round" />)}
                  {cal.stalls.map((s) => <polygon key={s.id} points={s.poly.map(pt).join(" ")} fill={s.kind === "accessible" ? "rgba(59,130,246,0.55)" : "rgba(34,197,94,0.45)"} stroke="#fff" strokeOpacity="0.8" strokeWidth="0.8" vectorEffect="non-scaling-stroke" />)}
                  {cal.footprints.map((f, i) => {
                    const c = at(centre(f.points));
                    const name = drawn[i]?.name || "";
                    return (
                      <g key={f.id}>
                        <polygon points={f.points.map(pt).join(" ")} fill={i === 0 ? "#4b3f2a" : "#3b4756"} stroke={drawn[i]?.id === selected ? "#fbbf24" : "#93a4b8"} strokeWidth={drawn[i]?.id === selected ? 2 : 1} vectorEffect="non-scaling-stroke"
                          style={{ cursor: "move", touchAction: "none" }} onPointerDown={(e) => startDrag(e, "move", i)} />
                        {name && <text x={c.x} y={c.y} fontSize={dot * 2.2} textAnchor="middle" dominantBaseline="central" fill="#e2e8f0" pointerEvents="none" fontWeight="600">{name}</text>}
                      </g>
                    );
                  })}
                  {selBox && (
                    <g style={{ cursor: "nwse-resize", touchAction: "none" }} onPointerDown={(e) => startDrag(e, "resize", sel)}>
                      <circle cx={selBox.x1} cy={selBox.y1} r={dot * 3} fill="transparent" />
                      <circle cx={selBox.x1} cy={selBox.y1} r={dot * 1.1} fill="#fff" stroke="#0e1524" strokeWidth="1" vectorEffect="non-scaling-stroke" />
                    </g>
                  )}
                  {(cal.entrances?.length ? cal.entrances : [cal.entrance]).map((q, i) => (
                    <g key={`gate-${i}`} style={{ cursor: "grab", touchAction: "none" }} onPointerDown={(e) => startDrag(e, "entrance", i)}>
                      <circle cx={at(q).x} cy={at(q).y} r={dot * 3} fill="transparent" />
                      <circle cx={at(q).x} cy={at(q).y} r={dot * 1.2} fill="#f8fafc" stroke="#0e1524" strokeWidth="1" vectorEffect="non-scaling-stroke" />
                      <text x={at(q).x} y={at(q).y} fontSize={dot * 1.4} textAnchor="middle" dominantBaseline="central" fill="#0e1524" fontWeight="700" pointerEvents="none">{i + 1}</text>
                    </g>
                  ))}
                  {cal.building && (
                    <g style={{ cursor: "grab", touchAction: "none" }} onPointerDown={(e) => startDrag(e, "door")}>
                      <circle cx={at(cal.building).x} cy={at(cal.building).y} r={dot * 3} fill="transparent" />
                      <circle cx={at(cal.building).x} cy={at(cal.building).y} r={dot * 1.2} fill="#f59e0b" stroke="#fff" strokeWidth="1" vectorEffect="non-scaling-stroke" />
                    </g>
                  )}
                </svg>
              ) : <p className="p-6 text-center text-sm text-neutral-400">Give at least one row a number of spaces.</p>}
            </div>
            <p className="text-xs text-neutral-400">
              {cal ? <>{total} spaces · about {hb.widthM} × {hb.lengthM} m · <span className="text-white">white dots</span> = entrances (drag them), <span className="text-amber-300">orange dot</span> = {cal.building?.name || "building"} door (drag it), <span className="text-blue-300">blue</span> = accessible</> : null}
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={onClose} className="rounded-lg px-3 py-2 text-sm text-neutral-200 ring-1 ring-white/15 hover:bg-white/5">Cancel</button>
              <button type="button" disabled={!cal} onClick={() => onBuild(cal)} className="rounded-lg bg-brand-500 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-400 disabled:opacity-40">Build this lot</button>
            </div>
          </div>
        </div>
        )}
      </div>
    </div>
  );
}
