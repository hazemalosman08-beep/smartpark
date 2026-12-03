// Main-thread handle on the in-browser vehicle detector (see detector.worker.js).
// One worker for the whole app; requests are serialized so frames never pile up.

// D-FINE: Apache-2.0 (free for commercial use), COCO weights by its authors;
// on the accuracy suite D-FINE-M is the best (no regressions, more cars found
// than YOLO11-S). YOLO11 (AGPL-3.0: not for a closed commercial product
// without an Ultralytics licence) stays only for comparison.
export const MODELS = {
  "dfine-m": { file: "models/dfine-m.onnx", label: "D-FINE-M (most accurate)" },
  "dfine-s": { file: "models/dfine-s.onnx", label: "D-FINE-S (faster)" },
  "dfine-n": { file: "models/dfine-n.onnx", label: "D-FINE-N (fastest)" },
  accurate: { file: "models/yolo11s.onnx", label: "YOLO11-S (AGPL, comparison only)" },
  fast: { file: "models/yolo11n.onnx", label: "YOLO11-N (AGPL, comparison only)" },
};
export const DEFAULT_MODEL = "dfine-m";
// ?detector=dfine-s in the address picks a model (for side-by-side tests).
const params = (() => { try { return new URLSearchParams(globalThis.location?.search || ""); } catch { return new URLSearchParams(); } })();
const asked = params.get("detector");
// ?aerial=off: no separate overhead-car model (YOLO11-OBB, AGPL) - for testing
// whether the general detector is enough from above.
export const AERIAL_MODEL_ON = params.get("aerial") !== "off";
// ?dfmin=0.3,0.4: D-FINE's confidence floors (vehicles, top-down look-alikes), for tuning.
const DFINE_MIN = params.get("dfmin")?.split(",").map(Number).filter((n) => n > 0 && n < 1);

let worker = null;
let nextId = 1;
const pending = new Map();
let status = { state: "idle", backend: "", error: null, model: MODELS[asked] ? asked : DEFAULT_MODEL };
const listeners = new Set();

function setStatus(patch) {
  status = { ...status, ...patch };
  listeners.forEach((fn) => fn(status));
}

export function onDetectorStatus(fn) {
  listeners.add(fn);
  fn(status);
  return () => listeners.delete(fn);
}

export const getDetectorStatus = () => status;

function modelUrl(model = status.model) {
  const base = import.meta.env?.BASE_URL || "/";
  return new URL(`${base}${(MODELS[model] || MODELS[DEFAULT_MODEL]).file}`, window.location.href).toString();
}

function ensureWorker() {
  if (worker) return worker;
  worker = new Worker(new URL("./detector.worker.js", import.meta.url), { type: "module" });
  worker.onmessage = (event) => {
    const msg = event.data;
    if (msg.type === "ready") setStatus({ state: "ready", backend: msg.backend, error: null });
    if (msg.type === "result" || msg.type === "error") {
      const request = pending.get(msg.id);
      if (!request) {
        if (msg.type === "error") setStatus({ state: "error", error: msg.message });
        return;
      }
      pending.delete(msg.id);
      if (msg.type === "error") {
        setStatus({ state: "error", error: msg.message });
        request.reject(new Error(msg.message));
      } else {
        setStatus({ state: "ready", backend: msg.backend, error: null });
        request.resolve(msg);
      }
    }
  };
  worker.onerror = (event) => {
    setStatus({ state: "error", error: event.message || "Detector crashed" });
    pending.forEach((request) => request.reject(new Error("Detector crashed")));
    pending.clear();
    worker = null;
  };
  return worker;
}

export function preloadDetector(model = status.model) {
  if (status.state === "ready" && status.model === model) return;
  setStatus({ state: "loading", model });
  ensureWorker().postMessage({ type: "init", modelUrl: modelUrl(model) });
}

export function setDetectorModel(model) {
  if (!MODELS[model] || model === status.model) return;
  // A new model needs a fresh worker (sessions are not swapped in place).
  worker?.terminate();
  worker = null;
  pending.forEach((request) => request.reject(new Error("Model changed")));
  pending.clear();
  setStatus({ state: "idle", backend: "", model });
  preloadDetector(model);
}

/**
 * Detect vehicles in a video, image or canvas.
 * Returns { boxes: [{x,y,w,h,score,label}] in % of the frame, ms, backend, tiled }.
 */
// Top-down look-alikes ("cell phone" etc.) are kept only when they are part of
// a consistent group of car-sized objects, or the camera is set to overhead.
// Then any box far from the typical car size (a whole row read as one "bus")
// is dropped.
export function filterLookalikes(boxes, { overhead = false } = {}) {
  const alike = boxes.filter((b) => b.lookalike && b.score >= 0.2);
  const useAlike = overhead || alike.length >= 3;
  // With aerial-model cars present, street-model look-alikes are not needed.
  const hasAerial = boxes.some((b) => b.aerial);
  let kept = boxes.filter((b) => !b.lookalike || (!hasAerial && useAlike && b.score >= 0.12));
  if (useAlike && kept.length >= 5) {
    const areas = kept.filter((b) => b.score >= 0.25).map((b) => b.w * b.h).sort((a, b) => a - b);
    const median = areas[Math.floor(areas.length / 2)] || 0;
    if (median > 0) kept = kept.filter((b) => b.w * b.h <= median * 3.5 && b.w * b.h >= median * 0.2);
  }
  return kept;
}

/**
 * aerial: false | true | "only" — also run (or only run) the aerial-photo model,
 * which recognises cars seen from straight above.
 */
export async function detectVehiclesLocal(source, { tiles = true, hires = false, minScore = 0.12, overhead = false, aerial = false } = {}) {
  const width = source.videoWidth || source.naturalWidth || source.width;
  const height = source.videoHeight || source.naturalHeight || source.height;
  if (!width || !height) return { boxes: [], ms: 0, backend: status.backend, tiled: false };
  const bitmap = await createImageBitmap(source);
  const id = nextId++;
  if (status.state === "idle") setStatus({ state: "loading" });
  return new Promise((resolve, reject) => {
    pending.set(id, { resolve: (msg) => resolve({ ...msg, boxes: filterLookalikes(msg.boxes, { overhead }) }), reject });
    ensureWorker().postMessage({ type: "detect", id, bitmap, tiles, hires, minScore, aerial: AERIAL_MODEL_ON ? aerial : false, dfineMin: DFINE_MIN?.length === 2 ? DFINE_MIN : null, aerialUrl: new URL(`${import.meta.env?.BASE_URL || "/"}models/yolo11s-aerial.onnx`, window.location.href).toString(), modelUrl: modelUrl() }, [bitmap]);
  });
}
