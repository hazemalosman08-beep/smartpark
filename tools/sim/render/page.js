// Test page driven by tools/sim/render/run.mjs: draws the simulated lot from a
// camera (scene.js), adds camera noise, and runs the app's own car detector
// (src/lib/vision/vehicleDetector.js, D-FINE-M by default) on the picture.
import { createLotScene } from "./scene.js";
import { detectVehiclesLocal, preloadDetector, getDetectorStatus } from "@/lib/vision/vehicleDetector.js";

let lot = null, out = null;

window.setLot = (data) => {
  lot = createLotScene(data);
  out = document.createElement("canvas");
  out.width = data.W; out.height = data.H;
  return true;
};
window.useModel = (url) => lot.useModel(url);
window.warmDetector = async () => {
  preloadDetector();
  while (!["ready", "error"].includes(getDetectorStatus().state)) await new Promise((r) => setTimeout(r, 200));
  return getDetectorStatus();
};

// a camera's picture: sensor noise (more at night), a little softness, and
// low-sun haze towards the sun
function finish(src, mode, seed) {
  const g = out.getContext("2d", { willReadFrequently: true });
  g.filter = "blur(0.6px)";
  g.drawImage(src, 0, 0);
  g.filter = "none";
  const img = g.getImageData(0, 0, out.width, out.height), d = img.data;
  let s = seed >>> 0 || 1;
  const amp = mode === "night" ? 22 : 7;
  for (let i = 0; i < d.length; i += 4) {
    s = (s * 1664525 + 1013904223) >>> 0;
    const n = ((s >>> 8) / 16777216 - 0.5) * amp;
    d[i] += n; d[i + 1] += n; d[i + 2] += n;
  }
  g.putImageData(img, 0, 0);
  return out;
}

/**
 * opts: { cam:{p,f,u,fx}, cars:[{x,y,a,L,Wd,Hh,flip,seed}], mode, seed, detect, small, jpeg }
 * returns { boxes (pixels), ms, small: {width,height,data(base64 RGBA)}, jpeg (data URL) }
 */
window.shoot = async (o) => {
  const { canvas, sun } = lot.render(o.cam, o.cars, o.mode, o.seed);
  const pic = finish(canvas, o.mode, o.seed);
  if (o.mode === "lowsun" && sun) { // veiling glare: a bright wash from the side the sun is on
    const g = pic.getContext("2d");
    const right = o.cam.r[0] * (sun.x - o.cam.p[0]) + o.cam.r[1] * (sun.y - o.cam.p[1]);
    const facing = o.cam.f[0] * (sun.x - o.cam.p[0]) + o.cam.f[1] * (sun.y - o.cam.p[1]);
    if (facing > 0) {
      const gx = right > 0 ? pic.width : 0;
      const grad = g.createRadialGradient(gx, 0, 0, gx, 0, pic.width * 0.9);
      grad.addColorStop(0, "rgba(255,236,200,0.55)"); grad.addColorStop(1, "rgba(255,236,200,0)");
      g.fillStyle = grad; g.fillRect(0, 0, pic.width, pic.height);
    }
  }
  const res = { boxes: [], ms: 0 };
  if (o.detect) {
    const r = await detectVehiclesLocal(pic, { tiles: true, hires: true, overhead: false, aerial: false });
    res.ms = r.ms;
    res.backend = r.backend;
    res.boxes = r.boxes.map((b) => ({ x: (b.x / 100) * pic.width, y: (b.y / 100) * pic.height, w: (b.w / 100) * pic.width, h: (b.h / 100) * pic.height, score: b.score, label: b.label }));
  }
  if (o.small) { // the app's pavement check works on a 640 px wide copy
    const c = document.createElement("canvas");
    c.width = o.small; c.height = Math.round((o.small * pic.height) / pic.width);
    const g = c.getContext("2d", { willReadFrequently: true });
    g.drawImage(pic, 0, 0, c.width, c.height);
    const px = g.getImageData(0, 0, c.width, c.height).data;
    let bin = "";
    for (let i = 0; i < px.length; i += 0x8000) bin += String.fromCharCode.apply(null, px.subarray(i, i + 0x8000));
    res.small = { width: c.width, height: c.height, data: btoa(bin) };
  }
  if (o.jpeg) res.jpeg = pic.toDataURL("image/jpeg", 0.85);
  return res;
};
window.pageReady = true;
// pipeline check: the detector on a real photo (e.g. one from test/accuracy)
window.detectUrl = async (url) => {
  const img = new Image(); img.src = url; await img.decode();
  const r = await detectVehiclesLocal(img, { tiles: true, hires: true, overhead: false, aerial: false });
  return { n: r.boxes.length, ms: r.ms, w: img.naturalWidth };
};
// debugging: the worker's boxes before the main thread's look-alike filter
window.rawUrl = async (url) => {
  const img = new Image(); img.src = url; await img.decode();
  const w = new Worker(new URL("../../../src/lib/vision/detector.worker.js", import.meta.url), { type: "module" });
  const bitmap = await createImageBitmap(img);
  const modelUrl = new URL("/models/dfine-m.onnx", location.href).toString();
  const msg = await new Promise((res) => { w.onmessage = (e) => { if (e.data.type === "result" || e.data.type === "error") res(e.data); }; w.postMessage({ type: "detect", id: 1, bitmap, tiles: true, hires: true, minScore: 0.12, aerial: false, raw: window.RAW, dfineMin: window.DFMIN || null, modelUrl }, [bitmap]); });
  w.terminate();
  return msg.boxes ? msg.boxes.map((b) => ({ l: b.label, s: +b.score.toFixed(2), la: !!b.lookalike, x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.w), h: Math.round(b.h) })) : msg;
};
