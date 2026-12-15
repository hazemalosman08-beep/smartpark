import React, { useEffect, useRef, useState } from "react";
import { Crop, Eraser, Grid3x3, ImagePlus, Loader2, Plus, Rows3, RotateCcw, Undo2, Wand2 } from "lucide-react";
import { fillRowAt } from "@/lib/vision/fillRow";
import { addSpaceAt, removeRowAt, removeSpaceAt } from "@/lib/vision/spaceEdits";
import { autoMapLot } from "@/lib/vision/autoMap";
import { imagePixels } from "@/lib/vision/stallFinder";
import { findSatelliteStalls } from "@/lib/vision/satelliteStalls";
import { detectVehiclesLocal } from "@/lib/vision/vehicleDetector";
import { detectSatelliteSpaces } from "@/lib/vision/spaceModel";
import { mergeSpaces } from "@/lib/vision/hybrid";
import { fillLotAuto, labelNew, roughCapacity, templatesFrom } from "@/lib/vision/latticeFill";
import { combineSpaces, detectLayout, layoutToStalls } from "@/lib/vision/parkingLayoutAdapter";
import { extendRows } from "@/lib/vision/rowExtend";

// Spaces seen from above, found the same way as from a camera picture: the
// parked cars (car detector) plus the painted lines (general finder). The
// thin-line satellite finder is only the fallback when that finds next to
// nothing: on the labelled photos it put many spaces in the wrong place.
// (Labelled photos, spaces found: drone 81/81, garage 51/51, yellow 50/70;
// before, without the cars and keeping whichever finder found more: 59, 50, 3.)
// The map corners of part of a picture (x0..x1, y0..y1 in % of it).
const geoCut = (g, x0, x1, y0, y1) => ({
  maxlat: g.maxlat - ((g.maxlat - g.minlat) * y0) / 100, minlat: g.maxlat - ((g.maxlat - g.minlat) * y1) / 100,
  minlon: g.minlon + ((g.maxlon - g.minlon) * x0) / 100, maxlon: g.minlon + ((g.maxlon - g.minlon) * x1) / 100,
});

const insideOf = (p, poly) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
};

export async function findSpaces(img, mask = null) {
  const max = 1600;
  const k = Math.min(1, max / Math.max(img.naturalWidth, img.naturalHeight));
  const c = document.createElement("canvas");
  c.width = Math.round(img.naturalWidth * k); c.height = Math.round(img.naturalHeight * k);
  const x = c.getContext("2d", { willReadFrequently: true });
  x.drawImage(img, 0, 0, c.width, c.height);
  // Only inside the lot's outline: the rest is blacked out for the search.
  if (mask?.length >= 3) {
    x.globalCompositeOperation = "destination-in";
    x.beginPath();
    mask.forEach((p, i) => (i ? x.lineTo : x.moveTo).call(x, (p.x / 100) * c.width, (p.y / 100) * c.height));
    x.closePath(); x.fill();
    x.globalCompositeOperation = "destination-over";
    x.fillStyle = "#000"; x.fillRect(0, 0, c.width, c.height);
    x.globalCompositeOperation = "source-over";
  }
  // The parking layout module searches the same picture in a worker meanwhile.
  const layoutSearch = detectLayout(x.getImageData(0, 0, c.width, c.height), mask).catch(() => null);
  const sat = findSatelliteStalls(x.getImageData(0, 0, c.width, c.height));
  const satStalls = sat.stalls.map((st) => ({ ...st, label: `${st.row}${st.index}`, id: `${st.row}${st.index}-${Math.random().toString(36).slice(2, 7)}`, auto: true }));
  // Parked cars (boxes in % of the picture, so the same on the scaled canvas).
  let vehicles = [];
  try { vehicles = (await detectVehiclesLocal(mask ? c : img, { tiles: true, hires: true, overhead: true, aerial: true })).boxes || []; } catch { /* no detector: paint only */ }
  let general = { stalls: [], lanes: [], entrance: null };
  try { general = autoMapLot({ image: imagePixels(mask ? c : img), vehicles, view: "overhead" }); } catch { /* the satellite result stands */ }
  let best = general.stalls.length >= 4 || general.stalls.length >= satStalls.length ? general : { stalls: satStalls, lanes: [], entrance: null };
  // Faint lines (a picture of a big, mostly empty lot): when what was found
  // covers little of the lot, its most regular row is the template and the
  // rest of the lot is searched for rows exactly like it.
  try {
    const cands = [...templatesFrom(best.stalls), ...templatesFrom(satStalls)];
    if (cands.length && best.stalls.length < roughCapacity(cands[0], mask, c.width, c.height) * 0.3) {
      const fill = fillLotAuto(x.getImageData(0, 0, c.width, c.height), cands, { mask, stalls: best.stalls, vehicles, dropMismatched: true });
      // Spaces from the earlier finders turned or sized unlike the lot's own pattern are dropped.
      if (fill.stalls.length) best = { ...best, stalls: [...fill.kept, ...labelNew(fill.stalls, fill.kept)] };
    }
  } catch { /* the result so far stands */ }
  // The layout module's rows: the fuller of the two results is kept, and the
  // other fills its gaps (spaces turned the same way, not overlapping).
  try {
    const layout = layoutToStalls(await layoutSearch);
    if (layout.length) best = { ...best, stalls: combineSpaces(best.stalls, layout, c.width / c.height).stalls };
  } catch { /* the result so far stands */ }
  // Rows that stop short of where their paint ends: walked out space by space.
  try {
    const more = extendRows(x.getImageData(0, 0, c.width, c.height), best.stalls, { mask });
    if (more.length) best = { ...best, stalls: [...best.stalls, ...more] };
  } catch { /* the result so far stands */ }
  // A trained satellite model (if deployed) adds the spaces the rules missed.
  try {
    const model = sat.spacing ? await detectSatelliteSpaces(c, sat.spacing) : null;
    if (model?.length) {
      const merged = mergeSpaces(best.stalls, model, { vehicles });
      return { ...best, stalls: merged.stalls, vehicles, model: { added: merged.added, confirmed: merged.confirmed } };
    }
  } catch { /* no model, or it failed: the rule-based result stands */ }
  return { ...best, vehicles };
}
import { EMPTY_CALIBRATION, normalizeCalibration } from "@/lib/vision/lot";

/**
 * Step 1 of a lot's live feed: drop a satellite / aerial image of the lot.
 * Its spaces are found automatically (painted lines seen from above); the
 * image becomes the lot's 3D animation. onReady({ blob, calibration }) or null.
 */
// Where a picture may come from. Staff confirm one before any picture is read.
export const IMAGE_SOURCES = [
  ["own", "My own photo (or a drone photo taken for us)"],
  ["organisation", "My organisation's licensed aerial imagery"],
  ["public", "Public-domain government aerial imagery"],
];
export const RIGHTS_VERSION = 2;

/**
 * initial: { blob, calibration } of a lot already saved from a photo: opens it
 * with its spaces to fix them (no new search, no crop; its agreement stands).
 */
export default function AerialDrop({ onReady, initial = null }) {
  const inputRef = useRef(null);
  const [source, setSource] = useState("");
  const [agreed, setAgreed] = useState(false);
  const allowed = Boolean(source && agreed);
  // Fixing the result: a tool, the step-back history, the picture and its cars.
  const [tool, setTool] = useState(null); // "remove" | "removeRow" | "fill" | "add"
  const [note, setNote] = useState("");
  const history = useRef([]);
  const imgRef = useRef(null);
  const carsRef = useRef([]);
  const fileRef = useRef(null);
  const [url, setUrl] = useState(null);
  const [busy, setBusy] = useState(false);
  const [over, setOver] = useState(false);
  const [found, setFound] = useState(null); // { calibration }
  const [error, setError] = useState("");
  // Crop: drag a box around the lot; only that part is kept (spaces are
  // found inside it, and it is what fills the lot on the 3D map).
  const [cropping, setCropping] = useState(false);
  const [box, setBox] = useState(null); // { x0, y0, x1, y1 } in % of the picture
  // Drawn crop for a tilted lot or part of one: draw its boundary like a
  // marker (releasing closes it); only the inside is searched (the picture is cut to the outline's bounding box).
  const [cropShape, setCropShape] = useState("box"); // "box" | "outline"
  const [outline, setOutline] = useState([]); // [{ x, y }] in % of the picture
  const drawing = useRef(false);
  const [closed, setClosed] = useState(false); // released: the line joins up and fills in
  const drag = useRef(null);
  const original = useRef(null); // the image before cropping
  const [cropped, setCropped] = useState(false);
  const meta = useRef(null); // { geo, mask } for an image fetched online
  // No online imagery: satellite tiles from map providers are not licensed
  // for finding spaces in a commercial product. Staff add their own picture.
  useEffect(() => () => { if (url) URL.revokeObjectURL(url); }, [url]);
  useEffect(() => {
    if (!initial?.blob) return;
    setSource(initial.calibration?.imageRights?.source || "own"); setAgreed(true);
    fileRef.current = initial.blob;
    setUrl(URL.createObjectURL(initial.blob));
    setFound({ calibration: initial.calibration });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  const at = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    return { x: Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100)), y: Math.max(0, Math.min(100, ((e.clientY - r.top) / r.height) * 100)) };
  };
  const stopCrop = () => { setCropping(false); setBox(null); setOutline([]); setClosed(false); };
  const cropReady = cropShape === "outline" ? closed && outline.length >= 3 : Boolean(box);
  const applyCrop = async () => {
    const poly = cropShape === "outline" && outline.length >= 3 ? outline : null;
    if (!poly && !box) return;
    const xs = poly ? poly.map((q) => q.x) : [box.x0, box.x1], ys = poly ? poly.map((q) => q.y) : [box.y0, box.y1];
    const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
    if (x1 - x0 < 3 || y1 - y0 < 3) { setError(poly ? "Draw around a bigger area." : "Drag a bigger box around the lot."); return; }
    const img = new Image();
    img.src = url;
    await img.decode();
    const W = img.naturalWidth, H = img.naturalHeight;
    const sx = Math.round((x0 / 100) * W), sy = Math.round((y0 / 100) * H), sw = Math.round(((x1 - x0) / 100) * W), sh = Math.round(((y1 - y0) / 100) * H);
    // Kept at the picture's own resolution (enlarging blurs the thin lines).
    const k = 1;
    const c = document.createElement("canvas");
    c.width = Math.round(sw * k); c.height = Math.round(sh * k);
    const x = c.getContext("2d");
    x.imageSmoothingQuality = "high";
    x.drawImage(img, sx, sy, sw, sh, 0, 0, c.width, c.height);
    const blob = await new Promise((res) => c.toBlob(res, "image/png"));
    stopCrop();
    // An image fetched online keeps its place on the map after cropping.
    const m = meta.current;
    const rel = (q) => ({ x: ((q.x - x0) / (x1 - x0)) * 100, y: ((q.y - y0) / (y1 - y0)) * 100 });
    const cm = poly ? { geo: m?.geo && geoCut(m.geo, x0, x1, y0, y1), mask: poly.map(rel) } : m ? {
      geo: m.geo && geoCut(m.geo, x0, x1, y0, y1),
      mask: m.mask?.map(rel),
    } : null;
    take(new File([blob], "satellite-cropped.png", { type: "image/png" }), { keepOriginal: true, meta: cm });
  };

  const fromDrop = async (dt) => {
    // Files only: pictures are not copied off other websites.
    const f = [...(dt.files || [])].find((x) => x.type.startsWith("image/"));
    if (f) return take(f);
    return setError("Drop the image file itself (your drone photo or your organisation's aerial picture).");
  };
  // A screenshot pasted with Cmd/Ctrl + V.
  useEffect(() => {
    const onPaste = (e) => { const f = [...(e.clipboardData?.files || [])].find((x) => x.type.startsWith("image/")); if (f) { e.preventDefault(); take(f); } };
    if (!allowed) return undefined;
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  });
  const take = async (file, { keepOriginal = false, meta: m = undefined } = {}) => {
    if (!allowed) { setError("First say where the picture is from and tick the agreement below."); return; }
    if (!file || !file.type.startsWith("image/")) { setError("Drop an image (an aerial picture of the lot)."); return; }
    if (!keepOriginal) { original.current = file; meta.current = m || null; original.meta = meta.current; }
    else if (m !== undefined) meta.current = m;
    setCropped(keepOriginal);
    setError(""); setFound(null); onReady(null); setBusy(true);
    const u = URL.createObjectURL(file);
    setUrl(u);
    try {
      const img = new Image();
      img.src = u;
      await img.decode();
      const result = await findSpaces(img, meta.current?.mask);
      carsRef.current = result.vehicles || [];
      fileRef.current = file;
      history.current = []; setTool(null); setNote("");
      // The staff member's statement about the picture goes with the lot (the picture itself stays on this device).
      const imageRights = { source, agreed: true, version: RIGHTS_VERSION, at: new Date().toISOString() };
      const calibration = normalizeCalibration({ ...EMPTY_CALIBRATION, stalls: result.stalls, lanes: result.lanes, entrance: result.entrance || null, view: "overhead", aspect: img.naturalWidth / img.naturalHeight, imageRights,
        // The crop drawn round the lot (% of this picture): fitted inside the map lot.
        ...(meta.current?.mask?.length >= 3 ? { outline: meta.current.mask } : {}) });
      setFound({ calibration });
      onReady({ blob: file, calibration, geo: meta.current?.geo || null });
    } catch (err) {
      setError(err?.message || "Could not read this image.");
    }
    setBusy(false);
  };

  const edit = (stalls, msg) => {
    history.current.push(found.calibration);
    const calibration = normalizeCalibration({ ...found.calibration, stalls });
    setFound({ calibration });
    onReady({ blob: fileRef.current, calibration, geo: meta.current?.geo || null });
    setNote(msg);
  };
  const undo = () => {
    const prev = history.current.pop();
    if (!prev) return;
    setFound({ calibration: prev });
    onReady({ blob: fileRef.current, calibration: prev, geo: meta.current?.geo || null });
    setNote("Undone.");
  };
  const onTap = (e) => {
    const p = at(e);
    const stalls = found.calibration.stalls;
    let r = null;
    if (tool === "remove") r = removeSpaceAt(stalls, p) || { miss: "Tap inside a space to remove it." };
    else if (tool === "removeRow") r = removeRowAt(stalls, p) || { miss: "Tap a space in the row to remove." };
    else if (tool === "add") r = addSpaceAt(stalls, p, found.calibration.aspect) || { miss: "There is already a space there." };
    else if (tool === "lot") {
      const tpl = stalls.find((s) => s.poly.length === 4 && insideOf(p, s.poly));
      if (!tpl) r = { miss: "Tap inside a space that is right (green). If there is none, add one first with Add one space." };
      else {
        try {
          const mask = cropped ? meta.current?.mask : null;
          const f = fillLotAuto(imagePixels(imgRef.current, 1600), [tpl], { mask, stalls: stalls.filter((s) => s !== tpl), vehicles: carsRef.current });
          r = f.stalls.length
            ? { stalls: [...stalls.filter((s) => s !== tpl), ...labelNew(f.stalls, stalls)], note: `Added ${f.stalls.length} spaces in ${f.rows} rows like ${tpl.label || "that one"}. Remove any that are wrong (Remove a row helps).` }
            : { miss: "No more rows like that one were found. Try a space in another part of the lot." };
        } catch (err) { r = { miss: err?.message || "Could not fill the lot from that space." }; }
      }
    }
    else if (tool === "fill") {
      try {
        const f = fillRowAt(imagePixels(imgRef.current, 1600), p, stalls, carsRef.current);
        r = f.stalls.length
          ? { stalls: [...stalls, ...f.stalls], note: `Added ${f.stalls.length} space${f.stalls.length === 1 ? "" : "s"} (row ${f.stalls[0].row}${f.method === "template" ? ", sized like the nearest row" : ", from its painted lines"}). Remove any that are wrong.` }
          : { miss: "No row found there. Tap on the painted lines of the missed row, or use Add one space." };
      } catch (err) { r = { miss: err?.message || "Could not fill the row here." }; }
    }
    if (r?.stalls) edit(r.stalls, r.note);
    else if (r?.miss) setNote(r.miss);
  };
  const TOOLS = [
    ["lot", "Fill the lot like this space", Grid3x3],
    ["fill", "Fill a missed row", Wand2],
    ["add", "Add one space", Plus],
    ["remove", "Remove a space", Eraser],
    ["removeRow", "Remove a row", Rows3],
  ];

  return (
    <div className="mx-auto flex w-full max-w-4xl flex-col gap-3 p-4">
      {!url && (
        <fieldset className="rounded-xl bg-white/[0.03] p-3 text-left text-sm text-brand-100/90 ring-1 ring-white/10">
          <legend className="px-1 text-xs font-semibold uppercase tracking-wide text-brand-200">Where is the picture from?</legend>
          <div className="flex flex-col gap-1.5">
            {IMAGE_SOURCES.map(([id, label]) => (
              <label key={id} className="flex cursor-pointer items-center gap-2">
                <input type="radio" name="image-source" value={id} checked={source === id} onChange={() => setSource(id)} className="accent-brand-400" />
                {label}
              </label>
            ))}
          </div>
          <label className="mt-3 flex cursor-pointer items-start gap-2 text-xs text-brand-100/80">
            <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 accent-brand-400" />
            <span>
              I have the right to use this picture to map this lot. I am responsible for the picture I add.
              The picture stays on this device; only the spaces found in it are shared.
            </span>
          </label>
        </fieldset>
      )}
      <div
        aria-disabled={!allowed}
        onClick={() => { if (!url && allowed) inputRef.current?.click(); }}
        onDragOver={(e) => { e.preventDefault(); setOver(true); }}
        onDragLeave={() => setOver(false)}
        onDrop={(e) => { e.preventDefault(); setOver(false); fromDrop(e.dataTransfer); }}
        className={`relative flex min-h-[340px] ${url ? "" : allowed ? "cursor-pointer" : "cursor-not-allowed opacity-50"} flex-col items-center justify-center gap-3 overflow-hidden rounded-2xl border-2 border-dashed text-center transition ${over ? "border-brand-400 bg-brand-500/10" : "border-brand-500/40 bg-white/[0.02] hover:bg-white/[0.04]"}`}
      >
        {url ? (
          <div className="relative w-full">
            <img ref={imgRef} src={url} alt="Aerial picture of the lot" className="block w-full" />
            {found && !cropping && (
              <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
                {cropped && meta.current?.mask?.length >= 3 && <path d={`M0,0H100V100H0Z M${meta.current.mask.map((q) => `${q.x},${q.y}`).join(" L")}Z`} fill="rgba(0,0,0,0.5)" fillRule="evenodd" />}
                {found.calibration.stalls.map((s) => <polygon key={s.id} points={s.poly.map((q) => `${q.x},${q.y}`).join(" ")} fill={s.auto === false ? "rgba(56,189,248,0.3)" : s.inferred ? "rgba(251,191,36,0.25)" : "rgba(34,197,94,0.25)"} stroke={s.auto === false ? "#38bdf8" : s.inferred ? "#fbbf24" : "#4ade80"} strokeWidth="0.2" strokeDasharray={s.inferred ? "0.6 0.4" : undefined} />)}
              </svg>
            )}
            {found && !cropping && tool && (
              <div className="absolute inset-0 cursor-crosshair select-none" aria-label={TOOLS.find((t) => t[0] === tool)?.[1]} onPointerDown={onTap} />
            )}
            {cropping && cropShape === "outline" && (
              <div className="absolute inset-0 cursor-crosshair touch-none select-none" aria-label="Draw around the area to keep"
                onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); drawing.current = true; setClosed(false); setOutline([at(e)]); }}
                onPointerMove={(e) => {
                  if (!drawing.current) return;
                  const p = at(e);
                  // Like a marker: a point every half percent of the picture.
                  setOutline((o) => (o.length && Math.hypot(p.x - o[o.length - 1].x, p.y - o[o.length - 1].y) < 0.5 ? o : [...o, p]));
                }}
                onPointerUp={() => { drawing.current = false; setClosed(true); }}
                onPointerCancel={() => { drawing.current = false; setClosed(true); }}>
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
                  {/* While drawing: just the line. On release: the ends join and the inside fills in. */}
                  {closed && outline.length >= 3
                    ? <polygon points={outline.map((q) => `${q.x},${q.y}`).join(" ")} fill="rgba(74,222,128,0.3)" stroke="#4ade80" strokeWidth="2.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
                    : outline.length >= 2 && <polyline points={outline.map((q) => `${q.x},${q.y}`).join(" ")} fill="none" stroke="#4ade80" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" vectorEffect="non-scaling-stroke" />}
                </svg>
                
              </div>
            )}
            {cropping && cropShape === "box" && (
              <div className="absolute inset-0 cursor-crosshair select-none" aria-label="Drag a box around the lot"
                onPointerDown={(e) => { e.currentTarget.setPointerCapture(e.pointerId); const p = at(e); drag.current = p; setBox({ x0: p.x, y0: p.y, x1: p.x, y1: p.y }); }}
                onPointerMove={(e) => { if (!drag.current) return; const p = at(e); setBox({ x0: drag.current.x, y0: drag.current.y, x1: p.x, y1: p.y }); }}
                onPointerUp={() => { drag.current = null; }}>
                <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="pointer-events-none absolute inset-0 h-full w-full">
                  {box ? (() => {
                    const x0 = Math.min(box.x0, box.x1), x1 = Math.max(box.x0, box.x1), y0 = Math.min(box.y0, box.y1), y1 = Math.max(box.y0, box.y1);
                    return (
                      <>
                        <path d={`M0,0H100V100H0Z M${x0},${y0}V${y1}H${x1}V${y0}Z`} fill="rgba(0,0,0,0.55)" fillRule="evenodd" />
                        <rect x={x0} y={y0} width={x1 - x0} height={y1 - y0} fill="none" stroke="#4ade80" strokeWidth="0.4" strokeDasharray="1.5 1" />
                      </>
                    );
                  })() : <rect x="0" y="0" width="100" height="100" fill="rgba(0,0,0,0.35)" />}
                </svg>
                {!box && <p className="pointer-events-none absolute inset-x-0 top-1/2 -translate-y-1/2 text-center text-base font-semibold text-white drop-shadow">Drag a box around the lot</p>}
              </div>
            )}
          </div>
        ) : (
          <>
            <ImagePlus className="h-10 w-10 text-brand-300" />
            <p className="text-lg font-semibold text-white">Add an overhead picture of the lot</p>
            <p className="max-w-md text-sm text-brand-100/70">Drop it here, click to choose one, or paste it (Cmd/Ctrl + V). Crop it to the lot so it fits the lot exactly.</p>
            <p className="max-w-md text-xs text-brand-100/60">{allowed ? "Best: a drone photo taken straight down when the lot is empty." : "First choose where the picture is from and tick the agreement above."}</p>
          </>
        )}
        <input ref={inputRef} type="file" accept="image/*" className="hidden" onChange={(e) => { take(e.target.files?.[0]); e.target.value = ""; }} />
      </div>
      {url && !initial && (
        <div className="flex flex-wrap items-center gap-2">
          {cropping ? (
            <>
              <div className="flex rounded-md ring-1 ring-white/15" role="group" aria-label="Crop shape">
                {[["box", "Box"], ["outline", "Draw"]].map(([k, label]) => (
                  <button key={k} onClick={() => { setCropShape(k); setBox(null); setOutline([]); setClosed(false); }} aria-pressed={cropShape === k}
                    className={`px-3 py-1.5 text-sm first:rounded-l-md last:rounded-r-md ${cropShape === k ? "bg-white/15 font-semibold text-white" : "text-brand-100 hover:bg-white/5"}`}>{label}</button>
                ))}
              </div>
              <button onClick={applyCrop} disabled={!cropReady} className="flex items-center gap-1.5 rounded-md bg-brand-500 px-3 py-1.5 text-sm font-semibold text-white disabled:opacity-40"><Crop className="h-4 w-4" /> Crop</button>
              {cropShape === "outline" && outline.length > 0 && (
                <button onClick={() => { setOutline([]); setClosed(false); }} className="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm text-brand-100 ring-1 ring-white/15 hover:bg-white/5"><Eraser className="h-4 w-4" /> Clear</button>
              )}
              <button onClick={stopCrop} className="rounded-md px-3 py-1.5 text-sm text-brand-100 ring-1 ring-brand-400/40 hover:bg-white/5">Cancel</button>
            </>
          ) : (
            <>
              <button onClick={() => { setCropping(true); setBox(null); setOutline([]); setClosed(false); }} className="flex items-center gap-1.5 rounded-md bg-white/10 px-3 py-1.5 text-sm text-white ring-1 ring-white/15 hover:bg-white/15"><Crop className="h-4 w-4" /> Crop to the lot</button>
              {cropped && original.current && (
                <button onClick={() => take(original.current, { meta: original.meta || null })} className="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm text-brand-100 ring-1 ring-white/15 hover:bg-white/5"><RotateCcw className="h-4 w-4" /> Undo crop</button>
              )}
              <button onClick={() => inputRef.current?.click()} className="rounded-md px-3 py-1.5 text-sm text-brand-100 ring-1 ring-white/15 hover:bg-white/5">Use my own image</button>
            </>
          )}
        </div>
      )}
      {found && !cropping && !busy && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl bg-white/[0.03] p-2 ring-1 ring-white/10">
          <span className="px-1 text-xs font-semibold uppercase tracking-wide text-brand-200">Fix the spaces</span>
          {TOOLS.map(([id, label, Icon]) => (
            <button key={id} onClick={() => { setTool(tool === id ? null : id); setNote(tool === id ? "" : `${label}: tap the picture.`); }} aria-pressed={tool === id}
              className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm ring-1 ${tool === id ? "bg-brand-500 text-white ring-brand-400" : "text-brand-100 ring-white/15 hover:bg-white/5"}`}>
              <Icon className="h-4 w-4" /> {label}
            </button>
          ))}
          <button onClick={undo} disabled={!history.current.length} className="flex items-center gap-1.5 rounded-md px-3 py-1.5 text-sm text-brand-100 ring-1 ring-white/15 hover:bg-white/5 disabled:opacity-40"><Undo2 className="h-4 w-4" /> Undo</button>
          {tool && <button onClick={() => { setTool(null); setNote(""); }} className="ml-auto rounded-md px-3 py-1.5 text-sm text-brand-100 hover:bg-white/5">Done</button>}
        </div>
      )}
      <p className="text-sm text-brand-100/80">
        {busy ? <span className="flex items-center gap-2"><Loader2 className="h-4 w-4 animate-spin" /> Finding the parked cars and the spaces… (the first time takes longer: the car finder loads)</span>
          : error ? <span className="text-rose-200">{error}</span>
          : found && note ? <><b>{found.calibration.stalls.length}</b> spaces. {note}</>
          : found && initial ? <><b>{found.calibration.stalls.length}</b> spaces. Fix any mistakes with the tools above, then press <b>Save</b>.</>
          : found ? <>Found <b>{found.calibration.stalls.length}</b> spaces{found.calibration.stalls.some((s) => s.inferred) ? <> (<span className="text-amber-300">{found.calibration.stalls.filter((s) => s.inferred).length} dashed yellow</span> were guessed across a faded line: check them)</> : null}. Use <b>Crop to the lot</b> so only the lot is searched and it fills the lot on the map exactly, fix any mistakes below, then press <b>Next</b>.</>
          : null}
      </p>
    </div>
  );
}
