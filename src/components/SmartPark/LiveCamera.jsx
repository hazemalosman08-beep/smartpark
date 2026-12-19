import { direction } from "@/lib/vision/traffic";
import React, { useCallback, useEffect, useRef, useState } from "react";
import { Cpu, Eraser, FileVideo, Grid3x3, Loader2, MapPin, Pause, Play, Route, ScanSearch,
  Smartphone, Sparkles, Square, SquareDashed, Trash2, Video, VideoOff, LogOut as ExitIcon,
  Building2, Building, Accessibility, Wand2, FileDown, ArrowLeftRight,
} from "lucide-react";
import RemoteCameraDialog from "@/components/SmartPark/RemoteCameraDialog";
import { makePairCode, receivePhoneCamera } from "@/lib/phoneLink";
import { DEFAULT_MODEL, detectVehiclesLocal, onDetectorStatus, preloadDetector, setDetectorModel, MODELS } from "@/lib/vision/vehicleDetector";
import { createTracker } from "@/lib/vision/tracker";
import { createGateCounter, insideNow, makeGateLine } from "@/lib/vision/gateCounter";
import { createPoseGuard, createViewMemory } from "@/lib/hybrid/spaceLock";
import { createTagRegistry } from "@/lib/hybrid/tags";
import { fingerprintFromPixels } from "@/lib/hybrid/appearance";
import {
  assignVehiclesToStalls, createOccupancy, dedupeStalls, occupancyCounts, groundPoint, guessView, makeStallRow, nextRowLetter, stallIoU,
} from "@/lib/vision/lot";
import { drawOverlay } from "@/lib/vision/overlay";
import { clearPhoto, loadPhoto, savePhoto } from "@/lib/photoStore";
import { autoMapLot } from "@/lib/vision/autoMap";
import { mergeSpaces } from "@/lib/vision/hybrid";
import { fillRowAt } from "@/lib/vision/fillRow";
import { buildAnnotation, captureMedia, downloadJson } from "@/lib/annotationExport";
import { detectSpacesWithModel } from "@/lib/vision/spaceModel";
import { estimateTilt, refineTilt } from "@/lib/vision/autoTilt";
import { findStallsByRows, imagePixels, stallAppearance } from "@/lib/vision/stallFinder";
import { pointInPolygon, projectOnSegment } from "@/lib/vision/geometry";
import { createLedger, matchByOutline, neighbours, pavementCheck, planCameraFor, readSpaces } from "@/lib/vision/parkedCars";

const TOOLS = {
  fill: { label: "Fill missed row", icon: Wand2, points: 0, color: "#a3e635", hint: ["Click inside a row of spaces the app missed: the whole row is filled from its painted lines. Click again for another row."] },
  row: { label: "Add row of spaces", icon: Grid3x3, points: 4, color: "#22d3ee", hint: ["Click the front-left corner of the row (aisle side)", "Front-right corner", "Back-right corner", "Back-left corner"] },
  stall: { label: "Single stall", icon: Square, points: 4, color: "#22d3ee", hint: ["Front-left corner (aisle side)", "Front-right corner", "Back-right corner", "Back-left corner"] },
  direction: { label: "Aisle direction", icon: Route, points: 0, color: "#fbbf24", hint: ["Tap a lane to cycle through forward, reverse and two-way travel"] },
  lane: { label: "Driving lane", icon: Route, points: Infinity, color: "#60a5fa", hint: ["Click along the centre of the lane, in driving direction. Double-click or press Enter to finish."] },
  entrance: { label: "Entrance", icon: MapPin, points: 1, color: "#4ade80", hint: ["Click where cars enter the lot"] },
  building: { label: "Building", icon: Building2, points: 1, color: "#fbbf24", hint: ["Click a building entrance drivers walk to. Each click adds one destination (drivers choose on the Driver tab); the guide picks the free space with the shortest walk."] },
  outline: { label: "Building outline", icon: Building, points: Infinity, color: "#fbbf24", hint: ["Click around the building's outline (seen from above). Double-click or press Enter to finish. It is shown as a 3D block on the Driver tab."] },
  spaceType: { label: "Space type", icon: Accessibility, points: 0, color: "#60a5fa", hint: ["Click a space to switch it: normal → accessible → reserved → normal"] },
  exit: { label: "Exit", icon: ExitIcon, points: 1, color: "#f472b6", hint: ["Click where cars leave the lot"] },
  ground: { label: "Lot corners", icon: SquareDashed, points: 4, color: "#38bdf8", hint: ["Click the far-left corner of the paved lot", "Far-right corner", "Near-right corner", "Near-left corner"] },
  gate: { label: "Count at the gate", icon: ArrowLeftRight, points: 3, color: "#facc15", hint: ["Click one side of the entrance road", "Click the other side: a line across the road that every car crosses", "Click inside the lot (the side cars drive in to)"] },
  erase: { label: "Remove", icon: Eraser, points: 0, color: "#f87171", hint: ["Click a space, lane, building or building outline to remove it"] },
};

const SOURCES_IDLE = "none";
// Shown by default; the rest (single stall, lanes, exit, lot corners) sit
// behind "More tools" — the automatic mapping covers them in most lots.
const MAIN_TOOLS = ["fill", "entrance", "building", "row", "erase"];

export default function LiveCamera({
  calibration,
  onCalibrationChange,
  lot,
  onUpdate,
  assignVehicleId,
  remoteCode = "",
  onRemoteCodeChange,
  visible = true,
  // Site mode: the spaces come from the site map (projected into this camera):
  // automatic mapping must not replace them.
  mapLocked = false,
  // { blob, nonce }: open this picture (e.g. the site map's aerial photo).
  openPicture = null,
}) {
  const stageRef = useRef(null);
  const canvasRef = useRef(null);
  const webcamRef = useRef(null);
  const phoneVideoRef = useRef(null);
  const fileVideoRef = useRef(null);
  const fileImgRef = useRef(null);
  const frozenRef = useRef(null);
  const streamRef = useRef(null);
  const fileInputRef = useRef(null);

  const [source, setSource] = useState(SOURCES_IDLE); // none | webcam | phone | image | video
  const [fileUrl, setFileUrl] = useState(null);
  const [frozen, setFrozen] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [detector, setDetector] = useState({ state: "idle" });
  const [perf, setPerf] = useState({ fps: 0, ms: 0, tiled: false });
  // ready: false until the first detection on the current picture finishes.
  const [counts, setCounts] = useState({ vehicles: 0, free: 0, occupied: 0, ready: false });
  // Gate counting: cars crossing the line staff drew across the entrance.
  const gateRef = useRef({ key: "", counter: null });
  const [gate, setGate] = useState({ in: 0, out: 0, start: 0 });
  // Entrance tags: each car crossing in gets a random tag and a colour/shape
  // fingerprint (no plate); crossing out, the closest tag is matched and its
  // data deleted, but only when the match is clear. Kept in this tab only.
  const memory = useRef(createViewMemory());
  const tagTracks = useRef(new Map());
  const [away,setAway] = useState(false);
  const offPlan = useRef(false);
  const poseGuard = useRef(createPoseGuard());
  const manualAway = useRef(false);
  const viewEpoch = useRef(0);
  const tagsRef = useRef(null);
  if (!tagsRef.current) tagsRef.current = createTagRegistry();
  const [tagNote, setTagNote] = useState(null); // { inside, last }
  const [tiling, setTiling] = useState("auto"); // auto | on | off
  const [tool, setTool] = useState(null);
  const [moreTools, setMoreTools] = useState(false);
  const [draft, setDraft] = useState([]);
  const [rowCount, setRowCount] = useState(8);
  const [groundSize, setGroundSize] = useState({ width: 60, length: 40 });
  const [frameRect, setFrameRect] = useState({ left: 0, top: 0, width: 0, height: 0 });
  const [remoteOpen, setRemoteOpen] = useState(false);

  const [phoneStream, setPhoneStream] = useState(null);
  const [phoneStatus, setPhoneStatus] = useState({ state: "starting" });
  const [phoneVideoPlaying, setPhoneVideoPlaying] = useState(false);

  // Wait for the phone while the phone source is selected.
  useEffect(() => {
    if (source !== "phone" || !remoteCode) return undefined;
    setPhoneStatus({ state: "starting" });
    const link = receivePhoneCamera(remoteCode, { onStream: setPhoneStream, onStatus: setPhoneStatus });
    return () => link.close();
  }, [source, remoteCode]);

  const trackerRef = useRef(createTracker());
  const occupancyRef = useRef(createOccupancy());
  const issuedRef = useRef(new Set()); // IDs handed out in this camera session
  const cycleRef = useRef(0);
  const autoDoneRef = useRef(new Set()); // sources already mapped automatically
  const sourceKeyRef = useRef("");
  const freshPictureRef = useRef(false); // a picture the user just opened (maybe another lot)
  const mapLockedRef = useRef(mapLocked);
  mapLockedRef.current = mapLocked;
  const mapRunRef = useRef(0); // automatic searches started (the space model answers the latest)
  const sourceStartRef = useRef(0);
  const findSpacesRef = useRef(null);
  const appearanceRef = useRef(null);
  const appearanceAt = useRef(0);
  // An angled camera linked to the plan by its ground rectangle: cars matched
  // by their whole outline, free only where bare pavement is seen, and a
  // ledger of cars seen parking and leaving (see parkedCars.js).
  const planCamRef = useRef({ key: null, value: null });
  const ledgerRef = useRef(createLedger());
  const parkedInRef = useRef(new Map()); // track key -> stall id it parked in
  const lookAt = useRef(0);
  const liveRef = useRef({ tracks: [], pending: [], statuses: new Map(), lastBoxes: [] });
  const cursorRef = useRef(null);
  const calRef = useRef(calibration);
  calRef.current = calibration;
  const lotRef = useRef(lot);
  lotRef.current = lot;
  const assignRef = useRef(assignVehicleId);
  assignRef.current = assignVehicleId;
  const onUpdateRef = useRef(onUpdate);
  onUpdateRef.current = onUpdate;

  useEffect(() => onDetectorStatus(setDetector), []);
  // Development only: lets the accuracy test read exactly what the app decided.
  useEffect(() => {
    if (!import.meta.env.DEV) return undefined;
    window.__smartparkLive = () => ({
      stalls: calRef.current.stalls,
      statuses: [...(liveRef.current.statuses || new Map()).entries()],
      vehicles: liveRef.current.tracks.filter((t) => t.state !== "lost").length,
      tracks: liveRef.current.tracks.map((t) => ({ id: t.vehicle_id, state: t.state, motion: t.motion, ground: Boolean(t.ground), box: [t.x, t.y, t.w, t.h] })),
      cameraStalls: calRef.current.stalls.map((st) => ({ id: st.id, label: st.label, poly: st.poly })),
    });
    return () => { delete window.__smartparkLive; };
  }, []);

  // ---------------------------------------------------------------- sources
  const media = useCallback(() => {
    if (frozen && frozenRef.current) return frozenRef.current;
    if (source === "webcam") return webcamRef.current;
    if (source === "video") return fileVideoRef.current;
    if (source === "image") return fileImgRef.current;
    if (source === "phone") return phoneVideoPlaying ? phoneVideoRef.current : null;
    return null;
  }, [source, frozen, phoneVideoPlaying]);
  const publishing = useRef(false);
  publishing.current = !frozen && (source === "phone" || source === "webcam");
  const mediaRef = useRef(media);
  mediaRef.current = media;

  const mediaSize = (el) => ({
    width: el?.videoWidth || el?.naturalWidth || el?.width || 0,
    height: el?.videoHeight || el?.naturalHeight || el?.height || 0,
  });
  const mediaReady = (el) => {
    if (!el) return false;
    if (el instanceof HTMLVideoElement) return el.readyState >= 2 && el.videoWidth > 0;
    if (el instanceof HTMLImageElement) return el.complete && el.naturalWidth > 0;
    return el.width > 0;
  };

  const resetTracking = useCallback(() => {
    trackerRef.current.reset();
    occupancyRef.current.reset();
    memory.current = createViewMemory();
    tagsRef.current = createTagRegistry();
    tagTracks.current.clear();
    ledgerRef.current.reset();
    parkedInRef.current.clear();
    planCamRef.current = {key:null,value:null};
    offPlan.current = false;
    manualAway.current = false;
    viewEpoch.current++;
    poseGuard.current = createPoseGuard();
    lookAt.current = appearanceAt.current = 0;
    appearanceRef.current = null;
    setAway(false);
    setTagNote(null);
    issuedRef.current = new Set();
    colorsRef.current = new Map();
    liveRef.current = { tracks: [], pending: [], statuses: new Map(), lastBoxes: [] };
    setCounts({ vehicles: 0, free: 0, occupied: 0, ready: false });
    gateRef.current.counter?.reset(); setGate((g) => ({ ...g, in: 0, out: 0 }));
    onUpdateRef.current?.({ tracks: [], statuses: new Map(), events: [], streaming: false });
  }, []);

  const stopAll = useCallback(() => {
    // A new source (or Stop) replaces the saved photo.
    clearPhoto();
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (fileUrl) URL.revokeObjectURL(fileUrl);
    setFileUrl(null);
    setFrozen(false);
    setSource(SOURCES_IDLE);
    setError(null);
    resetTracking();
  }, [fileUrl, resetTracking]);

  const startWebcam = async (facing = "environment") => {
    stopAll();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: facing, width: { ideal: 1920 }, height: { ideal: 1080 } },
        audio: false,
      });
      streamRef.current = stream;
      setSource("webcam");
      requestAnimationFrame(() => {
        if (webcamRef.current) {
          webcamRef.current.srcObject = stream;
          webcamRef.current.play().catch(() => {});
        }
      });
    } catch (err) {
      setError(err?.message || "Could not open the camera");
    }
  };

  const openFile = (file) => {
    if (!file) return;
    stopAll();
    const url = URL.createObjectURL(file);
    freshPictureRef.current = true;
    setFileUrl(url);
    const isVideo = file.type.startsWith("video/");
    setSource(isVideo ? "video" : "image");
    // Photos are kept so they come back with the lot map after a reload.
    if (!isVideo) savePhoto(file);
  };

  // A picture handed in from outside (the site map's aerial photo).
  useEffect(() => {
    if (openPicture?.stop) { stopAll(); return; }
    if (!openPicture?.blob) return;
    stopAll();
    freshPictureRef.current = false;
    setFileUrl(URL.createObjectURL(openPicture.blob));
    setSource("image");
  }, [openPicture?.nonce]);

  // After a reload: bring back the photo the saved lot map belongs to.
  useEffect(() => {
    let cancelled = false;
    loadPhoto().then((blob) => {
      if (cancelled || !blob || !calRef.current?.stalls?.length) return;
      setFileUrl(URL.createObjectURL(blob));
      setSource((current) => (current === SOURCES_IDLE ? "image" : current));
    });
    return () => { cancelled = true; };
  }, []);

  const openPhone = () => {
    stopAll();
    if (!remoteCode) onRemoteCodeChange?.(makePairCode());
    setSource("phone");
    setRemoteOpen(true);
  };

  useEffect(() => {
    const video = phoneVideoRef.current;
    setPhoneVideoPlaying(false);
    if (!video) return;
    video.srcObject = phoneStream || null;
    if (phoneStream) video.play().catch(() => {});
  }, [phoneStream]);

  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), []);
  useEffect(() => {
    sourceKeyRef.current = `${source}:${fileUrl || remoteCode}`;
    sourceStartRef.current = Date.now();
    lastFrameAt.current = 0;
  }, [source, fileUrl, remoteCode]);
  useEffect(() => { if (visible) preloadDetector(); }, [visible]);

  // Paste an image/video straight into the page.
  useEffect(() => {
    const onPaste = (e) => {
      if (!visible) return;
      const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith("image/") || i.type.startsWith("video/"));
      if (item) openFile(item.getAsFile());
    };
    window.addEventListener("paste", onPaste);
    return () => window.removeEventListener("paste", onPaste);
  });

  const freeze = () => {
    if (frozen) { setFrozen(false); return; }
    const el = mediaRef.current();
    if (!mediaReady(el)) return;
    const { width, height } = mediaSize(el);
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    canvas.getContext("2d").drawImage(el, 0, 0, width, height);
    frozenRef.current = canvas;
    setFrozen(true);
  };

  // ------------------------------------------------------------- layout fit
  const measure = useCallback(() => {
    const stage = stageRef.current;
    const el = mediaRef.current();
    if (!stage) return;
    const { width: vw, height: vh } = mediaSize(el);
    if (!vw || !vh) return;
    const cw = stage.clientWidth, ch = stage.clientHeight;
    const ratio = vw / vh;
    const width = cw / ch > ratio ? ch * ratio : cw;
    const height = cw / ch > ratio ? ch : cw / ratio;
    setFrameRect((prev) => {
      const next = { left: (cw - width) / 2, top: (ch - height) / 2, width, height };
      return Math.abs(prev.width - next.width) < 0.5 && Math.abs(prev.left - next.left) < 0.5 && Math.abs(prev.top - next.top) < 0.5 ? prev : next;
    });
    // Keep the frame aspect in the calibration (used when no ground plane is set).
    const aspect = Math.round((vw / vh) * 1000) / 1000;
    if (Math.abs((calRef.current?.aspect || 0) - aspect) > 0.01 && !calRef.current?.sample) {
      onCalibrationChange?.({ ...calRef.current, aspect });
    }
  }, [onCalibrationChange]);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return undefined;
    const observer = new ResizeObserver(measure);
    observer.observe(stage);
    const timer = setInterval(measure, 1000);
    return () => { observer.disconnect(); clearInterval(timer); };
  }, [measure]);

  // ---------------------------------------------------------- detection loop
  const still = source === "image" || frozen;
  // Real paint colour of each tracked car (used to draw it on the plan).
  const colorsRef = useRef(new Map());
  const sampleCanvas = useRef(null);
  const sampleColors = (el, tracks, every) => {
    if (!sampleCanvas.current) sampleCanvas.current = document.createElement("canvas");
    const c = sampleCanvas.current;
    c.width = 1; c.height = 1;
    const ctx = c.getContext("2d", { willReadFrequently: true });
    const { width, height } = mediaSize(el);
    for (const t of tracks) {
      if (t.state === "lost" || (colorsRef.current.has(t.key) && !every)) continue;
      // Centre of the body (roof / bonnet), averaged down to one pixel.
      const x = ((t.x + t.w * 0.3) / 100) * width, y = ((t.y + t.h * 0.3) / 100) * height;
      const w = Math.max(1, (t.w * 0.4 / 100) * width), h = Math.max(1, (t.h * 0.4 / 100) * height);
      try {
        ctx.drawImage(el, x, y, w, h, 0, 0, 1, 1);
        const [r, g, b] = ctx.getImageData(0, 0, 1, 1).data;
        colorsRef.current.set(t.key, `rgb(${r},${g},${b})`);
      } catch { /* frame not readable yet */ }
    }
    for (const key of colorsRef.current.keys()) if (!tracks.some((t) => t.key === key)) colorsRef.current.delete(key);
  };

  // A recent picture of the lot for the plan's photo backdrop.
  const lastFrameAt = useRef(0);
  const frameUrlRef = useRef(null);
  const snapshotFrame = (el, isStill) => {
    const now = Date.now();
    if (now - lastFrameAt.current < (isStill ? 0 : 1500)) return null;
    lastFrameAt.current = now;
    const { width, height } = mediaSize(el);
    const scale = Math.min(1, 1280 / Math.max(width, height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);
    canvas.getContext("2d").drawImage(el, 0, 0, canvas.width, canvas.height);
    canvas.toBlob((blob) => {
      if (!blob) return;
      const url = URL.createObjectURL(blob);
      const old = frameUrlRef.current;
      frameUrlRef.current = url;
      onUpdateRef.current?.({ frame: { url, width: canvas.width, height: canvas.height } });
      if (old) setTimeout(() => URL.revokeObjectURL(old), 4000);
    }, "image/jpeg", 0.82);
    return true;
  };

  const checkView = useCallback((el) => {
    let pose;
    try { pose = el?.srcObject?.getVideoTracks?.()[0]?.getSettings?.(); } catch { pose = null; }
    const hidden = manualAway.current || poseGuard.current(pose,Date.now());
    if (hidden === offPlan.current) return hidden;
    // Never infer gate crossings or parking from a jump between two views.
    viewEpoch.current++;
    offPlan.current = hidden;
    setAway(hidden);
    trackerRef.current.reset();
    occupancyRef.current.reset();
    tagTracks.current.clear();
    gateRef.current.counter?.forgetTracks();
    parkedInRef.current.clear();
    ledgerRef.current.reset();
    planCamRef.current = {key:null,value:null};
    appearanceAt.current = lookAt.current = 0;
    appearanceRef.current = null;
    return hidden;
  }, []);

  const process = useCallback((result, isStill, el) => {
    const cal = calRef.current;
    const lotNow = lotRef.current;
    const view = cal.view || "angled";
    const now = Date.now();
    if (offPlan.current && !isStill) {
      const statuses = memory.current.apply(cal.stalls,new Map(),now,{away:true});
      liveRef.current = {tracks:[],pending:[],statuses,lastBoxes:[]};
      setCounts({vehicles:0,occupied:0,free:0,ready:false,locked:[...statuses.values()].filter(s=>s.locked).length});
      onUpdateRef.current?.({tracks:[],statuses,events:[],streaming:true,still:false,camera:publishing.current});
      return;
    }
    // The camera's position from its ground rectangle (worked out again when the map changes).
    let pc = null;
    if (view === "angled" && cal.stalls.length) {
      const key = JSON.stringify([cal.ground, cal.aspect, cal.stalls.map((st) => [st.id,st.poly]), cal.lanes?.length]);
      if (planCamRef.current.key !== key) {
        let value = null;
        try { value = planCameraFor(cal, lotNow); } catch { value = null; }
        planCamRef.current = { key, value };
        ledgerRef.current.reset(); parkedInRef.current.clear();
      }
      pc = planCamRef.current.value;
    }
    const { tracks, events } = trackerRef.current.update(result.boxes, {
      now,
      still: isStill,
      assignId: (taken) => {
        const id = assignRef.current?.([...taken, ...issuedRef.current]);
        if (id) issuedRef.current.add(id);
        return id;
      },
      toGround: (box) => lotNow.toLot(groundPoint(box, view)),
      metersPerUnit: lotNow.metersPerUnit,
      hasStalls: cal.stalls.length > 0,
      locateAll: (list) => {
        if (pc) {
          const hit = matchByOutline(pc.outlines, list.map((v) => ({ ...pc.toSquare(v), ref: v })));
          const out = new Map();
          for (const [stallId, { vehicle }] of hit) out.set(vehicle.ref.key, cal.stalls.find((st) => st.id === stallId));
          return out;
        }
        const byStall = assignVehiclesToStalls(cal.stalls, list, view);
        const out = new Map();
        for (const [stallId, { vehicle }] of byStall) out.set(vehicle.key, cal.stalls.find((st) => st.id === stallId));
        return out;
      },
    });
    // Hidden parked cars still occupy their stall; lost moving ones do not.
    const present = tracks.filter((t) => t.state !== "lost" || t.motion === "parked");
    // Seen from above, also check whether each stall looks like empty pavement
    // (about once a second; every time for a photo).
    if (el && view === "overhead" && cal.stalls.length >= 4 && (isStill || now - appearanceAt.current > 1000)) {
      appearanceAt.current = now;
      try { appearanceRef.current = stallAppearance(imagePixels(el, 640), cal.stalls); } catch { appearanceRef.current = null; }
    }
    let statuses = occupancyRef.current.update(cal.stalls, present, {
      view, now, still: isStill, appearance: view === "overhead" ? appearanceRef.current : null,
    });
    if (pc) statuses = readWithLedger(pc, cal, tracks, present, statuses, el, isStill, now);
    // Cars crossing the gate line (a new line starts a new count).
    const gl = cal.gateLine || null, gk = gl ? JSON.stringify(gl) : "";
    if (gateRef.current.key !== gk) {
      gateRef.current = { key:gk, counter:gl ? createGateCounter(gl) : null };
      tagsRef.current = createTagRegistry();
      tagTracks.current.clear();
      setTagNote(null);
      setGate(g => ({...g,in:0,out:0}));
    }
    if (gateRef.current.counter && !isStill) {
      const gc = gateRef.current.counter.update(tracks, now);
      if (gc.events.length) {
        setGate((g) => ({ ...g, in: gc.in, out: gc.out }));
        let img = null;
        try { img = el ? imagePixels(el, 640) : null; } catch { img = null; }
        const reg = tagsRef.current, t0 = now / 1000;
        let last = null;
        for (const ev of gc.events) {
          const tr = tracks.find((x) => x.key === ev.key);
          const fp = img && tr ? fingerprintFromPixels(img, { x: (tr.x / 100) * img.width, y: (tr.y / 100) * img.height, w: (tr.w / 100) * img.width, h: (tr.h / 100) * img.height }) : null;
          if (ev.dir === "in") {
            const tag = reg.enter({at:t0,fingerprint:fp});
            tagTracks.current.set(ev.key,tag.id);
            last = tag.id+" in";
          }
          else {
            const m = reg.exit({ at: t0, fingerprint: fp });
            // Disappearing from a PTZ frame is never a gate crossing.
            if (m.sure && m.tag.confirmedSpace) memory.current.matchedExit(m.tag.confirmedSpace,now);
            last = m.sure ? m.tag.id + (m.tag.confirmedSpace ? " out · checking space" : " out · no linked space")
              : "Exit uncertain · kept spaces locked";
          }
        }
        reg.purge(t0);
        setTagNote({ inside: reg.size, last });
      }
    }
    if (!isStill) {
      const parked = new Set(), clear = new Set(), unseen = new Set();
      const ids = new Map();
      for (const st of cal.stalls) ids.set(st.label,ids.has(st.label) ? null : st.id);
      const visible = new Set(tracks.map(t=>t.key));
      for (const k of tagTracks.current.keys()) if (!visible.has(k)) tagTracks.current.delete(k);
      for (const tr of tracks) {
        if (tr.state !== "confirmed" || tr.motion !== "parked" || !tr.spot_label) continue;
        const id = ids.get(tr.spot_label);
        if (!id) continue;
        parked.add(id);
        const tag = tagsRef.current.get(tagTracks.current.get(tr.key));
        if (tag && tag.confirmedSpace !== id) {
          const other = tagsRef.current.bySpace(id);
          if (other && other.id !== tag.id) tagsRef.current.unlocate(other.id);
          tagsRef.current.confirm(tag.id,id,now/1000);
        }
      }
      for (const st of cal.stalls) {
        const verdict = pc?.verdicts?.get(st.id)?.verdict;
        if (pc?.ready && !parked.has(st.id) && verdict === "unseen") unseen.add(st.id);
        if (pc?.readAt === now && verdict === "taken" && !tracks.some(t=>t.state==="lost" && t.spot_label===st.label)) parked.add(st.id);
        if (!pc && view === "overhead" && appearanceAt.current === now &&
            appearanceRef.current?.get(st.id) >= 2 && statuses.get(st.id)?.status === "occupied") parked.add(st.id);
        if (pc?.readAt === now && verdict === "free") clear.add(st.id);
        if (!pc && view === "overhead" && appearanceAt.current === now &&
            appearanceRef.current?.get(st.id) < 1) clear.add(st.id);
      }
      statuses = memory.current.apply(cal.stalls,statuses,now,{parked,clear,unseen});
    }
    liveRef.current = { tracks, pending: trackerRef.current.pending(), statuses, lastBoxes: result.boxes };
    const c = occupancyCounts(cal.stalls, statuses);
    setCounts({ vehicles: tracks.filter((t) => t.state !== "lost").length, occupied: c.taken, free: c.open, ready: true,
      locked:[...statuses.values()].filter(s=>s.locked).length });
    if (el) {
      sampleColors(el, tracks, cycleRef.current % 20 === 0);
      snapshotFrame(el, isStill);
    }
    const coloured = tracks.map((t) => ({ ...t, color: colorsRef.current.get(t.key) }));
    liveRef.current.tracks = coloured;
    onUpdateRef.current?.({ tracks: coloured, statuses, events, streaming: true, still: isStill, camera: publishing.current && !isStill });
    // First look at a new picture: find the spaces automatically when nothing
    // is mapped, when only the sample lot is loaded, or when the user opened a
    // new picture and the old map was found automatically too (it may be
    // another lot). A map drawn by hand is kept.
    const key = sourceKeyRef.current;
    const settled = isStill || Date.now() - sourceStartRef.current > 4000;
    if (el && settled && !autoDoneRef.current.has(key) && tracks.length && !mapLockedRef.current) {
      const handDrawn = cal.stalls.some((st) => !st.auto);
      const replace = !cal.stalls.length || cal.sample || (freshPictureRef.current && !handDrawn);
      autoDoneRef.current.add(key);
      if (replace) findSpacesRef.current?.(el, false, { fresh: true });
      else if (freshPictureRef.current) setNotice("This picture still shows the spaces drawn for the previous one. Use Clear map, then Find spaces automatically, if it is a different lot.");
      freshPictureRef.current = false;
    }
  }, []);

  // The plan-linked camera's reading: cars seen parking or leaving update the
  // ledger; about every 2 s a look at the whole lot (cars by outline, bare
  // pavement where no car is) does too. Without enough pavement in view to
  // learn from, the usual reading is kept.
  const readWithLedger = (pc, cal, tracks, present, statuses, el, isStill, now) => {
    const ledger = ledgerRef.current, parkedIn = parkedInRef.current;
    const byLabel = new Map(cal.stalls.map((st) => [st.label, st.id]));
    for (const t of tracks) {
      const id = t.motion === "parked" && t.spot_label ? byLabel.get(t.spot_label) : null;
      if (id && parkedIn.get(t.key) !== id) { ledger.parked(id, now, neighbours(pc.geoms, id)); parkedIn.set(t.key, id); }
      else if (t.motion === "moving" && parkedIn.has(t.key)) { ledger.left(parkedIn.get(t.key), now); parkedIn.delete(t.key); }
    }
    if (!el || !(isStill || now - lookAt.current > 2000)) return pc.ready ? fromLedger(cal, statuses, now) : statuses;
    lookAt.current = now;
    let looksEmpty = null;
    const boxes = present.filter((t) => t.motion !== "moving").map((t) => pc.toSquare(t));
    try {
      const pixels = imagePixels(el, 640);
      looksEmpty = pavementCheck(pixels, { project: pc.cam.project, toPixel: pc.toPixel(pixels), aisle: pc.aisle, cars: tracks.map((t) => pc.toSquare(t)) });
    } catch { looksEmpty = null; }
    if (!looksEmpty) { pc.ready = false; return statuses; }
    pc.verdicts = readSpaces(pc.cam, pc.outlines, boxes, { looksEmpty }).verdicts;
    pc.readAt = now;
    ledger.observe(pc.verdicts, now);
    pc.ready = true;
    return fromLedger(cal, statuses, now);
  };
  const fromLedger = (cal, statuses, now) => {
    const known = ledgerRef.current.statuses(cal.stalls.map((st) => st.id), now);
    const out = new Map();
    for (const st of cal.stalls) {
      const k = known.get(st.id), prev = statuses.get(st.id);
      out.set(st.id, { ...(prev || {}), status: k.status, since: k.since, changing: false, confidence: k.status === "unknown" ? 0 : prev?.confidence ?? 0.8, vehicle_id: k.status === "occupied" ? prev?.vehicle_id || "" : "" });
    }
    return out;
  };

  useEffect(() => {
    if (source === SOURCES_IDLE) return undefined;
    let cancelled = false;
    let lastStillKey = "";
    let lastFrameTime = -1;
    let frames = 0;
    let windowStart = performance.now();
    let cycle = 0;
    const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
    (async () => {
      while (!cancelled) {
        const el = mediaRef.current();
        if (!mediaReady(el)) { await sleep(150); continue; }
        const isStill = source === "image" || frozen;
        // A paused or stalled video must not refresh the age of its last frame.
        if (!isStill && el instanceof HTMLVideoElement) {
          if (el.paused || el.ended || el.currentTime === lastFrameTime) { await sleep(120); continue; }
          lastFrameTime = el.currentTime;
        }
        if (!isStill && checkView(el)) {
          process(null, false, el);
          await sleep(250);
          continue;
        }
        const epoch = viewEpoch.current;
        const key = isStill ? `${source}:${frozen}:${fileUrl}:${calRef.current.view}` : "";
        if (isStill && key === lastStillKey) { await sleep(250); continue; }
        cycle += 1;
        // Small-vehicle boost (tiled pass): always on photos; on video every frame
        // with a GPU, otherwise every 4th frame so tracking stays responsive.
        const tiles = tiling === "on" || isStill || (tiling === "auto" && (detector.backend === "webgpu" || cycle % 4 === 0));
        try {
          // High-resolution pass: always on photos; on video with the small-car
          // boost (every frame on a GPU, every 4th frame otherwise).
          const boost = tiling !== "off" && tiles;
          const result = await detectVehiclesLocal(el, {
            tiles: isStill || (boost && detector.backend === "webgpu"),
            hires: isStill || boost,
            overhead: calRef.current.view === "overhead",
            // Aerial-photo model: on every photo (the view is not known yet) and
            // on live video when the camera looks down on the lot.
            aerial: isStill || calRef.current.view === "overhead",
          });
          if (cancelled) break;
          if (!isStill && (checkView(el) || epoch !== viewEpoch.current)) continue;
          cycleRef.current = cycle;
          process(result, isStill, el);
          if (isStill) lastStillKey = key;
          frames += 1;
          const elapsed = performance.now() - windowStart;
          if (elapsed > 1500) {
            setPerf({ fps: Math.round((frames / elapsed) * 10000) / 10, ms: Math.round(result.ms), tiled: result.tiled });
            frames = 0;
            windowStart = performance.now();
          }
          setError(null);
        } catch (err) {
          if (cancelled) break;
          setError(err?.message || "Vehicle detection failed");
          await sleep(1500);
        }
        await sleep(isStill ? 50 : 10);
      }
    })();
    return () => { cancelled = true; };
  }, [source, frozen, fileUrl, tiling, detector.backend, process, checkView]);

  // New camera->plan mapping: old trails are in the old plan coordinates.
  useEffect(() => { trackerRef.current.clearTrails(); }, [lot]);

  // Calibration changed: re-decide stalls from the vehicles already found.
  useEffect(() => {
    if (source === SOURCES_IDLE) return;
    const { tracks } = liveRef.current;
    const view = calibration.view || "angled";
    occupancyRef.current.reset();
    const present = tracks.filter((t) => t.state !== "lost" || t.motion === "parked");
    let appearance = null;
    const el = mediaRef.current();
    if (view === "overhead" && calibration.stalls.length >= 4 && mediaReady(el)) {
      try { appearance = stallAppearance(imagePixels(el, 640), calibration.stalls); } catch { appearance = null; }
    }
    appearanceRef.current = appearance;
    let statuses = occupancyRef.current.update(calibration.stalls, present, { view, still: true, appearance });
    if (!still) statuses = memory.current.apply(calibration.stalls,statuses,Date.now(),{away:offPlan.current});
    liveRef.current = { ...liveRef.current, statuses };
    const counted = occupancyCounts(calibration.stalls, statuses);
    setCounts((c) => ({ ...c, occupied: counted.taken, free: counted.open }));
    onUpdateRef.current?.({ tracks, statuses, events: [], streaming: true, still, camera: publishing.current && !still });
  }, [calibration.stalls, calibration.view]);

  // --------------------------------------------------------------- drawing
  useEffect(() => {
    let raf;
    const draw = () => {
      const canvas = canvasRef.current;
      if (canvas && frameRect.width) {
        const dpr = window.devicePixelRatio || 1;
        const w = Math.round(frameRect.width * dpr), h = Math.round(frameRect.height * dpr);
        if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
        const ctx = canvas.getContext("2d");
        ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
        const t = tool ? TOOLS[tool] : null;
        let preview = [];
        if (tool === "row" && draft.length === 3 && cursorRef.current) {
          preview = makeStallRow([...draft, cursorRef.current], Math.max(1, rowCount), "?").map((s) => s.poly);
        }
        drawOverlay(ctx, {
          width: frameRect.width,
          height: frameRect.height,
          calibration: calRef.current,
          statuses: liveRef.current.statuses,
          tracks: liveRef.current.tracks,
          pending: liveRef.current.pending,
          lotToCamera: lotRef.current?.toCamera,
          draft: t && t.points ? { points: draft, cursor: cursorRef.current, color: t.color, closed: t.points === 4, preview, labels: tool === "ground" ? ["1", "2", "3", "4"] : tool === "gate" ? ["A", "B", "LOT"] : tool === "row" || tool === "stall" ? ["FL", "FR", "BR", "BL"] : null } : null,
        });
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, [frameRect, tool, draft, rowCount]);

  // --------------------------------------------------------------- tools
  const pointFrom = (e) => {
    const r = e.currentTarget.getBoundingClientRect();
    return {
      x: Math.max(0, Math.min(100, ((e.clientX - r.left) / r.width) * 100)),
      y: Math.max(0, Math.min(100, ((e.clientY - r.top) / r.height) * 100)),
    };
  };

  const update = (patch) => onCalibrationChange?.({ ...calRef.current, ...patch, sample: false });

  const finishLane = (points = draft) => {
    if (tool === "outline") {
      if (points.length >= 3) update({ footprints: [...(calRef.current.footprints || []), { id: `fp-${Date.now()}`, points }] });
      setDraft([]);
      setTool(null);
      return;
    }
    if (points.length >= 2) update({ lanes: [...calibration.lanes, { id: `lane-${Date.now()}`, points }] });
    setDraft([]);
  };

  const commit = (points) => {
    const cal = calRef.current;
    if (tool === "row" || tool === "stall") {
      const row = nextRowLetter(cal.stalls);
      const stalls = makeStallRow(points, tool === "row" ? Math.max(1, Math.min(60, rowCount)) : 1, row);
      // Hand-drawn spaces replace any found automatically in the same place.
      update({ stalls: dedupeStalls([...cal.stalls, ...stalls]) });
    } else if (tool === "entrance") update({ entrance: points[0] });
    else if (tool === "gate") {
      const gl = makeGateLine(points[0], points[1], points[2]);
      if (gl) { update({ gateLine: gl }); setNotice("Gate line set: cars crossing it into the lot count IN, out of it OUT."); }
      else setNotice("Draw a longer line across the entrance road, then click well inside the lot.");
    }
    else if (tool === "building") {
      // The first building is the main one; more become choices for drivers.
      if (!cal.building) update({ building: points[0] });
      else {
        const n = (cal.buildings || []).length + 2;
        const name = (typeof window !== "undefined" && window.prompt("Name this building (drivers pick it as their destination)", `Building ${n}`)) || `Building ${n}`;
        update({ buildings: [...(cal.buildings || []), { id: `b-${Date.now()}`, ...points[0], name: name.slice(0, 40) }] });
      }
    }
    else if (tool === "exit") update({ exit: points[0] });
    else if (tool === "ground") update({ ground: { quad: points, width: groundSize.width, length: groundSize.length } });
    setDraft([]);
    if (tool === "entrance" || tool === "exit" || tool === "ground" || tool === "building" || tool === "gate") setTool(null);
  };

  const onPointerDown = (e) => {
    if (!tool) return;
    e.preventDefault();
    const p = pointFrom(e);
    if (tool === "direction") {
      const lanes = calRef.current.lanes;
      const hit = lanes.map(l => ({ l, d: Math.min(...l.points.slice(1).map((b,i) => projectOnSegment(p,l.points[i],b).distance)) }))
        .sort((a,b) => a.d-b.d)[0];
      if (!hit || hit.d > 2) { setNotice("Tap a marked lane to change its direction."); return; }
      const lane = hit.l;
      const oneWay = direction(lane) === 1 ? -1 : direction(lane) === -1 ? false : true;
      update({ lanes:lanes.map(l => l === lane ? { ...l, oneWay, auto:false } : l) });
      setNotice(oneWay ? "One-way aisle. Follow the arrows." : "Two-way aisle.");
      return;
    }
    if (tool === "fill") {
      const el = mediaRef.current();
      if (!mediaReady(el)) return;
      const cal = calRef.current;
      const vehicles = liveRef.current.tracks.filter((t) => t.state !== "lost");
      try {
        // A sharp copy of the picture: faint lines show better.
        const r = fillRowAt(imagePixels(el, 1600), p, cal.stalls, vehicles);
        if (r.stalls.length) {
          update({ stalls: [...cal.stalls, ...r.stalls] });
          setNotice(`Added ${r.stalls.length} space${r.stalls.length === 1 ? "" : "s"} (row ${r.stalls[0].row}${r.method === "template" ? ", sized like the nearest row" : ", from its painted lines"}). Remove any that are wrong.`);
        } else setNotice("No row found there. Click on the painted lines of a missed row, or use Add row of spaces.");
      } catch (err) { setNotice(err?.message || "Could not fill the row here"); }
      return;
    }
    if (tool === "spaceType") {
      const cal = calRef.current;
      const stall = [...cal.stalls].reverse().find((s) => pointInPolygon(p, s.poly));
      if (stall) {
        const next = { undefined: "accessible", accessible: "reserved", reserved: undefined }[stall.kind];
        update({ stalls: cal.stalls.map((s) => (s.id === stall.id ? { ...s, kind: next } : s)) });
      }
      return;
    }
    if (tool === "erase") {
      const cal = calRef.current;
      const near = (q) => Math.hypot(q.x - p.x, q.y - p.y) < 2.5;
      if (cal.building && near(cal.building)) { update({ building: null }); return; }
      if (cal.gateLine && projectOnSegment(p, cal.gateLine.a, cal.gateLine.b).distance < 1.5) { update({ gateLine: null }); return; }
      const extra = (cal.buildings || []).find(near);
      if (extra) { update({ buildings: cal.buildings.filter((b) => b !== extra) }); return; }
      const stall = [...cal.stalls].reverse().find((s) => pointInPolygon(p, s.poly));
      if (stall) { update({ stalls: cal.stalls.filter((s) => s.id !== stall.id) }); return; }
      const lane = cal.lanes.find((l) => l.points.some((a, i) => i && projectOnSegment(p, l.points[i - 1], a).distance < 1.5));
      if (lane) { update({ lanes: cal.lanes.filter((l) => l !== lane) }); return; }
      const fp = (cal.footprints || []).find((f) => pointInPolygon(p, f.points));
      if (fp) update({ footprints: cal.footprints.filter((f) => f !== fp) });
      return;
    }
    const spec = TOOLS[tool];
    const next = [...draft, p];
    if (next.length >= spec.points) commit(next);
    else setDraft(next);
  };

  useEffect(() => {
    const onKey = (e) => {
      if (!tool) return;
      if (e.key === "Escape") { setDraft([]); setTool(null); }
      if (e.key === "Enter" && (tool === "lane" || tool === "outline")) finishLane();
      if (e.key === "Backspace" && draft.length) setDraft(draft.slice(0, -1));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  // Find the parking spaces automatically: painted stall lines (overhead
  // pictures) plus every parked car that is not inside a found space.
  const findSpaces = (el = mediaRef.current(), manual = true, { fresh = false } = {}) => {
    if (!mediaReady(el)) return;
    // The sample lot belongs to no picture: it is replaced entirely.
    const cal = calRef.current.sample ? { ...calRef.current, stalls: [], lanes: [], entrance: null, exit: null, ground: null, building: null, buildings: [], footprints: [], sample: false } : calRef.current;
    const vehicles = liveRef.current.tracks.filter((t) => t.state !== "lost" && (still || t.motion !== "moving"));
    // First automatic run on an empty map: work out whether the camera looks
    // straight down or from the side.
    // The aerial-photo model only recognises cars seen from above: when it found
    // most of them, the picture is top-down.
    const boxes = liveRef.current.lastBoxes || [];
    const aerialShare = boxes.length ? boxes.filter((b) => b.aerial).length / boxes.length : 0;
    const looksAerial = boxes.length >= 4 && aerialShare >= 0.6 ? "overhead" : null;
    try {
      const pixels = imagePixels(el);
      const firstRun = !manual && (fresh || !cal.stalls.length);
      let guess = firstRun ? looksAerial || guessView(vehicles) : null;
      // Too few cars to tell (a nearly empty lot): the paint decides. A solid
      // grid of painted spaces read as a top-down picture means it is one.
      if (firstRun && !guess) {
        try { if (autoMapLot({ image: pixels, vehicles, view: "overhead" }).stats.painted >= 10) guess = "overhead"; } catch { /* no paint found */ }
      }
      const view = guess || cal.view || "angled";
      // Tilted camera: measure the tilt from the parked cars (unless the lot
      // corners were set by hand) so spaces and the plan are straightened.
      const manualGround = cal.ground && !cal.ground.auto ? cal.ground : null;
      const tilt = manualGround ? null : estimateTilt(vehicles, pixels.width, pixels.height);
      const ground = manualGround || (tilt ? refineTilt(pixels, tilt, findStallsByRows) : null);
      const result = autoMapLot({
        image: pixels,
        vehicles,
        view,
        ground,
        keepStalls: cal.stalls.filter((st) => !st.auto),
        keepLanes: cal.lanes.filter((l) => !l.auto),
        entrance: cal.entrance && !cal.entrance.auto ? cal.entrance : null,
      });
      // Space types set by hand (accessible, reserved) survive a new search.
      const typed = cal.stalls.filter((st) => st.kind);
      const stalls = typed.length ? result.stalls.map((st) => {
        if (st.kind) return st;
        const old = typed.find((o) => stallIoU(o, st) > 0.4);
        return old ? { ...st, kind: old.kind } : st;
      }) : result.stalls;
      const leftovers = calRef.current.sample ? { exit: null, building: null, buildings: [], footprints: [] } : {};
      update({ ...leftovers, stalls, lanes: result.lanes, entrance: result.entrance ?? cal.entrance, view, ground });
      // Hybrid: when a trained space model is deployed, it looks at the same
      // picture and adds the spaces the rules missed (in the background).
      const run = ++mapRunRef.current;
      detectSpacesWithModel(pixels).then((model) => {
        // A newer search started meanwhile: its result wins.
        if (!model || run !== mapRunRef.current) return;
        const merged = mergeSpaces(calRef.current.stalls, model, { vehicles });
        if (merged.added || merged.confirmed) {
          update({ stalls: merged.stalls });
          setNotice((n) => `${n || ""} Space model: ${merged.confirmed} confirmed, ${merged.added} added.`.trim());
        }
      }).catch(() => { /* no model or it failed: geometric result stands */ });
      const { painted, fromCars } = result.stats;
      setNotice(
        result.stalls.length
          ? `Found ${result.stalls.length} spaces — ${painted} from painted lines, ${fromCars} from parked cars.${ground ? " Tilted camera straightened." : view !== "overhead" ? " Painted lines are read in Overhead view only." : ""} Fix any with Remove / Add row of spaces.`
          : manual ? "No spaces found. Use Add row of spaces, or switch Camera view to Overhead for a top-down picture." : null,
      );
    } catch (err) {
      setNotice(err?.message || "Could not find spaces in this picture");
    }
  };
  findSpacesRef.current = findSpaces;

  const streaming = source !== SOURCES_IDLE;
  const spec = tool ? TOOLS[tool] : null;
  const hint = spec ? spec.hint[Math.min(draft.length, spec.hint.length - 1)] : null;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-2">
      {/* Source bar */}
      <div className="flex flex-wrap items-center gap-1.5">
        <Btn active={source === "webcam"} onClick={() => (source === "webcam" ? stopAll() : startWebcam())}><Video className="h-3.5 w-3.5" /> Webcam</Btn>
        <Btn active={source === "phone"} onClick={() => (source === "phone" ? setRemoteOpen(true) : openPhone())}><Smartphone className="h-3.5 w-3.5" /> Phone camera</Btn>
        <Btn active={source === "image" || source === "video"} onClick={() => fileInputRef.current?.click()}><FileVideo className="h-3.5 w-3.5" /> Photo / video file</Btn>
        <input ref={fileInputRef} type="file" accept="image/*,video/*" className="hidden" onChange={(e) => { openFile(e.target.files?.[0]); e.target.value = ""; }} />
        {streaming && source !== "image" && (
          <Btn active={frozen} onClick={freeze}>{frozen ? <Play className="h-3.5 w-3.5" /> : <Pause className="h-3.5 w-3.5" />} {frozen ? "Resume" : "Freeze frame"}</Btn>
        )}
        {streaming && !still && calibration.stalls.length>0 && <Btn active={away} onClick={()=>{
          manualAway.current = !away;
          const el = mediaRef.current();
          if (checkView(el)) process(null,false,el);
        }}>{away ? "Resume mapped view" : "View away"}</Btn>}
        {away && <span role="status" className="text-xs text-amber-200">Off view · Return to the mapped camera angle</span>}
        {counts.locked>0 && <span role="status" className="text-xs text-amber-200">{counts.locked} locked · awaiting view</span>}
        {streaming && <Btn onClick={stopAll}><VideoOff className="h-3.5 w-3.5" /> Stop</Btn>}
        <div className="ml-auto flex items-center gap-2 text-[11px] text-neutral-400">
          <Cpu className="h-3.5 w-3.5" />
          <select
            value={detector.model || DEFAULT_MODEL}
            onChange={(e) => setDetectorModel(e.target.value)}
            className="rounded border border-neutral-700 bg-neutral-900 px-1.5 py-1 text-[11px] text-neutral-200"
            title="Detection model"
          >
            {Object.entries(MODELS).map(([k, m]) => <option key={k} value={k}>{m.label}</option>)}
          </select>
          <select
            value={tiling}
            onChange={(e) => setTiling(e.target.value)}
            className="rounded border border-neutral-700 bg-neutral-900 px-1.5 py-1 text-[11px] text-neutral-200"
            title="Small / distant vehicle boost: also scans four zoomed tiles of the frame"
          >
            <option value="auto">Small-car boost: auto</option>
            <option value="on">Small-car boost: always</option>
            <option value="off">Small-car boost: off</option>
          </select>
        </div>
      </div>

      {/* Stage */}
      <div ref={stageRef} className="relative min-h-[45vh] flex-1 overflow-hidden rounded-xl border border-white/[0.06] bg-[radial-gradient(ellipse_at_center,#111a2b_0%,#070b12_75%)]">
        <video ref={webcamRef} playsInline muted onLoadedMetadata={measure} className="absolute inset-0 h-full w-full object-contain" style={{ display: source === "webcam" && !frozen ? "block" : "none" }} />
        {source === "video" && fileUrl && (
          <video ref={fileVideoRef} src={fileUrl} autoPlay loop muted playsInline onLoadedMetadata={measure} className="absolute inset-0 h-full w-full object-contain" style={{ display: frozen ? "none" : "block" }} />
        )}
        {source === "image" && fileUrl && (
          <img ref={fileImgRef} src={fileUrl} alt="Parking lot" onLoad={measure} className="absolute inset-0 h-full w-full object-contain" />
        )}
        <video
          ref={phoneVideoRef}
          autoPlay playsInline muted
          onLoadedMetadata={measure}
          onPlaying={() => { setPhoneVideoPlaying(true); setRemoteOpen(false); }}
          onEmptied={() => setPhoneVideoPlaying(false)}
          className="absolute inset-0 h-full w-full object-contain"
          style={{ display: source === "phone" && phoneVideoPlaying && !frozen ? "block" : "none" }}
        />
        {frozen && frozenRef.current && (
          <FrozenFrame canvas={frozenRef.current} onReady={measure} />
        )}

        {streaming && (
          <div
            className="absolute"
            style={{ left: frameRect.left, top: frameRect.top, width: frameRect.width, height: frameRect.height, cursor: tool ? "crosshair" : "default", touchAction: tool ? "none" : "auto" }}
            onPointerDown={onPointerDown}
            onPointerMove={(e) => { cursorRef.current = tool ? pointFrom(e) : null; }}
            onPointerLeave={() => { cursorRef.current = null; }}
            onDoubleClick={() => (tool === "lane" || tool === "outline") && finishLane(draft.slice(0, -1).length >= 2 ? draft.slice(0, -1) : draft)}
          >
            <canvas ref={canvasRef} className="pointer-events-none absolute inset-0 h-full w-full" />
            {(tool === "lane" || tool === "direction") &&
              <svg className="pointer-events-none absolute inset-0 h-full w-full" viewBox="0 0 100 100" preserveAspectRatio="none">
                <defs><marker id="sp-flow" viewBox="0 0 8 8" refX="4" refY="4" markerWidth="4" markerHeight="4" orient="auto"><path d="M0 0L8 4L0 8Z" fill="#ffcc41" /></marker></defs>
                {calibration.lanes.map((lane,i) => {
                  const dir = direction(lane);
                  const pts = dir < 0 ? [...lane.points].reverse() : lane.points;
                  return pts.slice(1).map((b,j) => {
                    const a = pts[j];
                    return <polyline key={i+"-"+j} points={[[a.x,a.y],[(a.x+b.x)/2,(a.y+b.y)/2],[b.x,b.y]].join(" ")}
                      fill="none" stroke={dir ? "#ffcc41" : "#60a5fa"} strokeWidth=".65" markerMid={dir ? "url(#sp-flow)" : undefined} />;
                  });
                })}
              </svg>}
          </div>
        )}

        {streaming && (
          <div className="pointer-events-none absolute left-3 top-3 flex items-center gap-2 rounded-full bg-black/70 px-2.5 py-1 text-[11px] font-mono text-white">
            <span className={`h-2 w-2 rounded-full ${still ? "bg-yellow-400" : "animate-pulse bg-red-500"}`} />
            {still ? (source === "image" ? "PHOTO" : "FROZEN") : source === "phone" ? "PHONE" : source === "video" ? "VIDEO" : "LIVE"}
            {detector.state === "loading" && <span className="flex items-center gap-1 text-cyan-300"><Loader2 className="h-3 w-3 animate-spin" /> loading model</span>}
            {detector.state === "ready" && !still && <span className="text-neutral-400">{perf.fps} fps · {perf.ms} ms · {detector.backend?.toUpperCase()}</span>}
          </div>
        )}
        {streaming && (
          <div className="pointer-events-none absolute right-3 top-3 flex items-stretch gap-1.5 text-right font-mono">
            {calibration.stalls.length > 0 && (
              <>
                <div className="rounded-lg bg-black/75 px-3 py-1.5">
                  <div className="text-lg font-bold leading-none text-white">{calibration.stalls.length}</div>
                  <div className="text-[9px] uppercase tracking-wider text-neutral-400">spaces</div>
                </div>
                <div className="rounded-lg bg-brand-500/90 px-3 py-1.5 text-white">
                  <div className="text-lg font-bold leading-none">{counts.ready ? counts.free : "…"}</div>
                  <div className="text-[9px] uppercase tracking-wider">open</div>
                </div>
                <div className="rounded-lg bg-red-500/85 px-3 py-1.5 text-white">
                  <div className="text-lg font-bold leading-none">{counts.ready ? counts.occupied : "…"}</div>
                  <div className="text-[9px] uppercase tracking-wider">taken</div>
                </div>
              </>
            )}
            {calibration.gateLine && (
              <div className="rounded-lg bg-yellow-400/90 px-3 py-1.5 text-black" title="Cars counted at the gate line since counting started">
                <div className="text-lg font-bold leading-none">{gate.in}↓ {gate.out}↑</div>
                <div className="text-[9px] uppercase tracking-wider">in / out · ≈{insideNow(gate.start, gate.in, gate.out, calibration.stalls.length || Infinity)} inside</div>
                {tagNote && <div className="mt-0.5 max-w-[11rem] text-[9px] leading-tight" title="Temporary tags: colour and shape only, no plates, deleted when the car is matched leaving">{tagNote.inside} tagged · {tagNote.last}</div>}
              </div>
            )}
            <div className="rounded-lg bg-black/75 px-3 py-1.5 text-brand-300">
              <div className="text-lg font-bold leading-none">{counts.ready ? counts.vehicles : "…"}</div>
              <div className="text-[9px] uppercase tracking-wider text-neutral-400">cars</div>
            </div>
          </div>
        )}
        {hint && (
          <div className="pointer-events-none absolute bottom-3 left-1/2 max-w-[92%] -translate-x-1/2 rounded-full border border-white/20 bg-black/80 px-3 py-1.5 text-center text-[11px] text-white">
            <b style={{ color: spec.color }}>{spec.label}:</b> {hint} <span className="text-neutral-400">· Esc to cancel{draft.length ? " · Backspace to undo" : ""}</span>
          </div>
        )}
        {source === "phone" && !phoneVideoPlaying && !remoteOpen && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-center text-sm text-neutral-300">
            <Smartphone className="h-8 w-8 text-brand-300" />
            {phoneStatus.state === "error" ? <span className="text-red-300">{phoneStatus.message}</span> : <span>Waiting for your phone… code <b className="font-mono">{remoteCode}</b></span>}
            <button onClick={() => setRemoteOpen(true)} className="rounded-md border border-neutral-600 px-3 py-1.5 text-xs hover:border-neutral-400">Show QR code</button>
          </div>
        )}
        {error && (
          <div className="absolute bottom-12 left-1/2 max-w-[90%] -translate-x-1/2 rounded-full border border-red-500/50 bg-red-500/20 px-3 py-1.5 text-center text-[11px] text-red-200">{error}</div>
        )}

        {!streaming && (
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-3 px-6 text-center">
            <ScanSearch className="h-10 w-10 text-brand-300" />
            <p className="text-sm text-neutral-200">Point a camera at the lot, or open a photo or video of it</p>
            <p className="max-w-md text-xs leading-relaxed text-neutral-500">
              Vehicles are detected on this device with a YOLO11 model (no upload needed), tracked frame to frame with a
              stable ID, and matched to the stalls you draw. You can also paste an image (Ctrl/Cmd+V).
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <Btn onClick={() => startWebcam()}><Video className="h-3.5 w-3.5" /> Start webcam</Btn>
              <Btn onClick={openPhone}><Smartphone className="h-3.5 w-3.5" /> Use phone as camera</Btn>
              <Btn onClick={() => fileInputRef.current?.click()}><FileVideo className="h-3.5 w-3.5" /> Open photo / video</Btn>
            </div>
            {detector.state === "error" && <p className="text-xs text-red-300">Detector: {detector.error}</p>}
          </div>
        )}
      </div>

      {/* Lot mapping tools */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[10px] font-semibold tracking-[0.18em] text-neutral-500">MAP THE LOT</span>
        {Object.entries(TOOLS).filter(([key]) => moreTools || MAIN_TOOLS.includes(key)).map(([key, t]) => (
          <Btn key={key} disabled={!streaming} active={tool === key} tone={t.color} onClick={() => { setDraft([]); setTool(tool === key ? null : key); }}>
            <t.icon className="h-3.5 w-3.5" /> {t.label}
          </Btn>
        ))}
        <button onClick={() => setMoreTools((v) => !v)} className="text-[11px] text-neutral-500 underline-offset-2 hover:text-neutral-300 hover:underline">
          {moreTools ? "Fewer tools" : "More tools"}
        </button>
        {tool === "row" && (
          <label className="flex items-center gap-1 text-[11px] text-neutral-300">
            stalls in row
            <input type="number" min={1} max={60} value={rowCount} onChange={(e) => setRowCount(Number(e.target.value) || 1)} className="w-14 rounded border border-neutral-700 bg-neutral-900 px-1.5 py-1 text-white" />
          </label>
        )}
        {tool === "lane" && draft.length >= 2 && <Btn onClick={() => finishLane()}>Finish lane</Btn>}
        {tool === "outline" && draft.length >= 3 && <Btn onClick={() => finishLane()}>Finish outline</Btn>}
        {tool === "ground" && (
          <span className="flex items-center gap-1 text-[11px] text-neutral-300">
            lot size
            <input type="number" min={5} value={groundSize.width} onChange={(e) => setGroundSize((s) => ({ ...s, width: Number(e.target.value) || 1 }))} className="w-14 rounded border border-neutral-700 bg-neutral-900 px-1.5 py-1 text-white" /> m wide (1→2) ×
            <input type="number" min={5} value={groundSize.length} onChange={(e) => setGroundSize((s) => ({ ...s, length: Number(e.target.value) || 1 }))} className="w-14 rounded border border-neutral-700 bg-neutral-900 px-1.5 py-1 text-white" /> m deep (2→3)
          </span>
        )}
        {calibration.gateLine && (
          <span className="flex items-center gap-1 text-[11px] text-neutral-300">
            Gate: cars inside when counting started
            <input type="number" min={0} value={gate.start} onChange={(e) => setGate((g) => ({ ...g, start: Math.max(0, Number(e.target.value) || 0) }))} className="w-16 rounded border border-neutral-700 bg-neutral-900 px-1.5 py-1 text-white" aria-label="Cars inside when counting started" />
            <button onClick={() => { gateRef.current.counter?.reset(); setGate((g) => ({ ...g, in: 0, out: 0 })); }} className="rounded px-1.5 py-1 text-neutral-400 underline hover:text-white">Reset count</button>
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[10px] font-semibold tracking-[0.18em] text-neutral-500">AUTO</span>
        <Btn disabled={!streaming || mapLocked} onClick={() => findSpaces()} title={mapLocked ? "Spaces come from the site map: find them on the site map" : undefined}><Sparkles className="h-3.5 w-3.5" /> Find spaces automatically</Btn>
        <span className="ml-2 text-[11px] text-neutral-400">Camera view:</span>
        <Btn active={calibration.view !== "overhead"} onClick={() => update({ view: "angled" })}>Angled</Btn>
        <Btn active={calibration.view === "overhead"} onClick={() => update({ view: "overhead" })}>Overhead</Btn>
        <Btn
          disabled={!calibration.stalls.length && !calibration.lanes.length && !calibration.entrance && !calibration.ground && !calibration.building}
          onClick={() => { if (window.confirm("Remove all stalls, lanes, entrance/exit, buildings and the lot corners?")) update({ stalls: [], lanes: [], entrance: null, exit: null, ground: null, building: null, buildings: [], footprints: [] }); }}
        >
          <Trash2 className="h-3.5 w-3.5" /> Clear map
        </Btn>
        <Btn
          disabled={!calibration.stalls.length || !streaming}
          onClick={() => {
            // Training data: this picture and its spaces as you corrected them.
            const el = mediaRef.current();
            if (!mediaReady(el)) return;
            const lotId = window.prompt("Name of this lot (all pictures of the same lot must use the same name, so they stay in the same dataset split)", calRef.current.lotId || "");
            if (lotId === null) return;
            update({ lotId });
            const image = captureMedia(el, `${lotId || "lot"}.jpg`);
            const annotation = buildAnnotation({ calibration: { ...calRef.current, lotId }, statuses: liveRef.current.statuses, image, lotId, cars: liveRef.current.tracks.filter((t) => t.state !== "lost") });
            downloadJson(`smartpark-${annotation.lot_id}-${Date.now()}.json`, annotation);
            setNotice(`Exported ${annotation.spaces.length} spaces (${annotation.spaces.filter((x) => x.corrected).length} corrected by hand) for training.`);
          }}
          title="Download this picture and its spaces as training data (smartpark-annotation/v1)"
        >
          <FileDown className="h-3.5 w-3.5" /> Export for training
        </Btn>
        {notice && <span className="text-[11px] text-cyan-200">{notice}</span>}
      </div>

      <RemoteCameraDialog
        open={remoteOpen}
        onOpenChange={setRemoteOpen}
        code={remoteCode}
        status={phoneStatus}
        onStop={() => { onRemoteCodeChange?.(""); setRemoteOpen(false); stopAll(); }}
        onNewCode={() => { setPhoneStream(null); onRemoteCodeChange?.(makePairCode()); }}
      />
    </div>
  );
}

function FrozenFrame({ canvas, onReady }) {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.width = canvas.width;
    el.height = canvas.height;
    el.getContext("2d").drawImage(canvas, 0, 0);
    onReady?.();
  }, [canvas, onReady]);
  return <canvas ref={ref} className="absolute inset-0 h-full w-full object-contain" />;
}

function Btn({ children, active, onClick, disabled, tone }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className={`flex items-center gap-1.5 rounded-md border px-2.5 py-1.5 text-[11px] transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${
        active ? "border-brand-500 bg-brand-500/10 text-brand-300" : "border-neutral-700 bg-neutral-900 text-neutral-300 hover:border-neutral-500 hover:text-white"
      }`}
      style={active && tone ? { borderColor: tone, color: tone, backgroundColor: `${tone}1a` } : undefined}
    >
      {children}
    </button>
  );
}
