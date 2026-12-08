// A 3D picture of the simulated lot from one camera, for testing the app's real
// car detector on something closer to video than boxes. Everything is drawn
// here from simple shapes (no downloaded models or textures): asphalt with
// painted lines, the buildings, the camera poles, and cars of the simulation's
// sizes (sedan, SUV, pickup) with glass, wheels and lights, in common colours.
// World units are metres, z up, the same as tools/sim/simCore.mjs.
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { DRACOLoader } from "three/examples/jsm/loaders/DRACOLoader.js";

// mulberry32: small seeds still give well-mixed first draws
const rnd = (seed) => { let a = seed >>> 0; return () => { a = (a + 0x6d2b79f5) >>> 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; };

function noiseTexture(size, base, spread, seed, { speckle = 0 } = {}) {
  const c = document.createElement("canvas");
  c.width = c.height = size;
  const g = c.getContext("2d"), img = g.createImageData(size, size), r = rnd(seed);
  for (let i = 0; i < size * size; i++) {
    let v = (r() - 0.5) * spread;
    if (speckle && r() < speckle) v += (r() - 0.3) * spread * 3;
    img.data[i * 4] = base[0] + v; img.data[i * 4 + 1] = base[1] + v; img.data[i * 4 + 2] = base[2] + v; img.data[i * 4 + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  // a few darker oil / tyre patches
  for (let k = 0; k < size / 16; k++) {
    g.fillStyle = `rgba(0,0,0,${0.03 + r() * 0.05})`;
    g.beginPath(); g.ellipse(r() * size, r() * size, 4 + r() * 20, 3 + r() * 10, r() * 3, 0, 7); g.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

// Common car colours (rough US shares) as [hex, metalness, roughness].
const PAINTS = [
  [0.24, 0xe9eaec, 0.1, 0.35], [0.22, 0x111214, 0.4, 0.3], [0.18, 0x5b5f64, 0.5, 0.35], [0.12, 0xa9adb2, 0.7, 0.3],
  [0.09, 0x1f3b6e, 0.5, 0.3], [0.09, 0x8e1a1a, 0.4, 0.3], [0.03, 0x6b5a45, 0.3, 0.4], [0.03, 0x2f4a33, 0.4, 0.35],
];
function paintFor(r) { let x = r(); for (const p of PAINTS) { if ((x -= p[0]) <= 0) return p; } return PAINTS[0]; }

// Side profiles (x forward, z up), from the car's length L and height H.
function profiles(L, H, kind) {
  const h = L / 2;
  if (kind === "pickup") return {
    body: [[-h, 0.42], [h, 0.42], [h, 0.95], [h - 0.15, 1.08], [h - 1.25, 1.12], [-h + 0.05, 1.12], [-h, 1.05]],
    glass: [[h - 3.05, 1.08], [h - 1.3, 1.08], [h - 1.95, H - 0.1], [h - 2.95, H - 0.1]],
    bed: [-h + 0.1, h - 3.15],
  };
  if (kind === "suv") return {
    body: [[-h, 0.38], [h, 0.38], [h, 0.82], [h - 0.25, 0.98], [h - 1.15, 1.03], [-h + 0.05, 1.05], [-h, 0.95]],
    glass: [[-h + 0.12, 1.0], [h - 1.2, 1.0], [h - 1.95, H - 0.1], [-h + 0.3, H - 0.1]],
  };
  return {
    body: [[-h, 0.33], [h, 0.33], [h, 0.62], [h - 0.2, 0.78], [h - 1.25, 0.88], [-h + 0.85, 0.9], [-h + 0.05, 0.85], [-h, 0.7]],
    glass: [[-h + 0.9, 0.86], [h - 1.3, 0.86], [h - 2.0, H - 0.1], [-h + 1.55, H - 0.1]],
  };
}
// a profile extruded across the car's width, centred, z up
function slab(points, width, bevel) {
  const s = new THREE.Shape(points.map(([x, z]) => new THREE.Vector2(x, z)));
  const g = new THREE.ExtrudeGeometry(s, { depth: Math.max(0.01, width - 2 * bevel), bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 1 });
  g.rotateX(Math.PI / 2);
  g.translate(0, width / 2 - bevel, 0);
  return g;
}

export function createLotScene({ W, H, stalls, lanes, buildings, poles, extent }) {
  const canvas = document.createElement("canvas");
  canvas.width = W; canvas.height = H;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, preserveDrawingBuffer: true });
  renderer.setSize(W, H, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  THREE.Object3D.DEFAULT_UP.set(0, 0, 1);

  // the sky, as reflections for paint and glass
  const pm = new THREE.PMREMGenerator(renderer);
  const skyScene = new THREE.Scene();
  const skyGeo = new THREE.SphereGeometry(100, 32, 16);
  const skyCol = [];
  const pos = skyGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const z = pos.getY(i) / 100; // sphere's own y is up before rotation
    const c = z > 0 ? new THREE.Color(0xbfd4ea).lerp(new THREE.Color(0x4f7fb8), Math.min(1, z * 1.5)) : new THREE.Color(0x6d6a63).lerp(new THREE.Color(0x3a3a38), Math.min(1, -z * 2));
    skyCol.push(c.r, c.g, c.b);
  }
  skyGeo.setAttribute("color", new THREE.Float32BufferAttribute(skyCol, 3));
  skyGeo.rotateX(Math.PI / 2);
  skyScene.add(new THREE.Mesh(skyGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide })));
  const envDay = pm.fromScene(skyScene, 0.02).texture;

  // ground: asphalt over the lot, grass and kerb beyond
  const [x0, y0, x1, y1] = extent;
  const asphaltTex = noiseTexture(512, [78, 78, 80], 26, 11, { speckle: 0.04 });
  asphaltTex.repeat.set((x1 - x0) / 9, (y1 - y0) / 9);
  const asphalt = new THREE.Mesh(new THREE.PlaneGeometry(x1 - x0, y1 - y0), new THREE.MeshStandardMaterial({ map: asphaltTex, roughness: 0.95, metalness: 0 }));
  asphalt.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0);
  asphalt.receiveShadow = true;
  scene.add(asphalt);
  const grassTex = noiseTexture(256, [86, 104, 62], 34, 5);
  grassTex.repeat.set(120, 120);
  const grass = new THREE.Mesh(new THREE.PlaneGeometry(1200, 1200), new THREE.MeshStandardMaterial({ map: grassTex, roughness: 1 }));
  grass.position.set((x0 + x1) / 2, (y0 + y1) / 2, -0.03);
  grass.receiveShadow = true;
  scene.add(grass);

  // painted space lines (each space's two long sides and its back)
  const paint = new THREE.MeshStandardMaterial({ color: 0xe8e6dc, roughness: 0.8, polygonOffset: true, polygonOffsetFactor: -2 });
  const lineGeos = [];
  const strip = (a, b, w = 0.12) => {
    const L = Math.hypot(b.x - a.x, b.y - a.y), g = new THREE.PlaneGeometry(L, w);
    g.rotateZ(Math.atan2(b.y - a.y, b.x - a.x));
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, 0.01);
    lineGeos.push(g);
  };
  for (const s of stalls) {
    const p = s.poly;
    for (let i = 0; i < 4; i++) strip(p[i], p[(i + 1) % 4]);
  }
  const lines = new THREE.Mesh(mergeGeometries(lineGeos), paint);
  lines.receiveShadow = true;
  scene.add(lines);

  // buildings: walls and a flat roof with a parapet
  const wallMat = new THREE.MeshStandardMaterial({ color: 0xcdbfa6, roughness: 0.9 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0x8a8a86, roughness: 0.95 });
  for (const b of buildings) {
    const shape = new THREE.Shape(b.points.map((p) => new THREE.Vector2(p.x, p.y)));
    const g = new THREE.ExtrudeGeometry(shape, { depth: b.h, bevelEnabled: false });
    const m = new THREE.Mesh(g, [roofMat, wallMat]);
    m.castShadow = m.receiveShadow = true;
    scene.add(m);
  }
  // camera poles with a lamp arm
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x9a9da1, metalness: 0.6, roughness: 0.5 });
  const lamps = [];
  for (const p of poles) {
    const g = new THREE.CylinderGeometry(0.09, 0.14, p.h, 10);
    g.rotateX(Math.PI / 2);
    const m = new THREE.Mesh(g, poleMat);
    m.position.set(p.x, p.y, p.h / 2);
    m.castShadow = true;
    scene.add(m);
    lamps.push(p);
  }

  // lights
  const hemi = new THREE.HemisphereLight(0xbfd4ea, 0x4a4740, 1);
  hemi.position.set(0, 0, 1);
  scene.add(hemi);
  const sun = new THREE.DirectionalLight(0xffffff, 3);
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  const sc = sun.shadow.camera, half = Math.max(x1 - x0, y1 - y0) / 2 + 10;
  sc.left = -half; sc.right = half; sc.top = half; sc.bottom = -half; sc.near = 1; sc.far = 600;
  sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.02;
  sun.target.position.set((x0 + x1) / 2, (y0 + y1) / 2, 0);
  scene.add(sun, sun.target);
  const lampLights = lamps.map((p) => {
    const l = new THREE.SpotLight(0xffe2b8, 0, 70, 1.1, 0.6, 1.6);
    l.position.set(p.x, p.y, p.h - 0.6);
    l.target.position.set(p.x + (p.ax - p.x) * 0.6, p.y + (p.ay - p.y) * 0.6, 0);
    scene.add(l, l.target);
    return l;
  });

  // shared car parts
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x14181d, metalness: 0.2, roughness: 0.08, envMapIntensity: 1.4 });
  const tyreMat = new THREE.MeshStandardMaterial({ color: 0x151515, roughness: 0.9 });
  const rimMat = new THREE.MeshStandardMaterial({ color: 0x8d9095, metalness: 0.8, roughness: 0.35 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x1b1b1c, roughness: 0.7 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xdfe4ea, roughness: 0.2, emissive: 0xfff3d6, emissiveIntensity: 0 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0x7a0c0c, roughness: 0.3, emissive: 0xff2010, emissiveIntensity: 0 });
  const paintMats = new Map();
  const paintMat = (p) => {
    if (!paintMats.has(p[1])) paintMats.set(p[1], new THREE.MeshStandardMaterial({ color: p[1], metalness: p[2], roughness: p[3] }));
    return paintMats.get(p[1]);
  };
  const geoCache = new Map();
  function carGeos(L, Wd, Hh) {
    const kind = Hh >= 1.9 ? "pickup" : Hh >= 1.7 ? "suv" : "sedan";
    const key = `${kind}:${L}:${Wd}:${Hh}`;
    if (geoCache.has(key)) return geoCache.get(key);
    const pr = profiles(L, Hh, kind);
    const body = slab(pr.body, Wd, 0.09);
    const glass = slab(pr.glass, Wd - 0.22, 0.05);
    // the roof in body colour, over the glass
    const top = pr.glass.slice(2).map(([x]) => x);
    const roof = new THREE.BoxGeometry(Math.abs(top[0] - top[1]) - 0.1, Wd - 0.34, 0.08);
    roof.translate((top[0] + top[1]) / 2, 0, Hh - 0.04);
    const parts = { kind, body, glass, roof };
    if (pr.bed) { // the open bed of a pickup: a dark floor between the sides
      const bed = new THREE.BoxGeometry(pr.bed[1] - pr.bed[0], Wd - 0.3, 0.04);
      bed.translate((pr.bed[0] + pr.bed[1]) / 2, 0, 1.13);
      parts.bed = bed;
    }
    const wheel = new THREE.CylinderGeometry(0.36, 0.36, 0.26, 20);
    const rim = new THREE.CylinderGeometry(0.22, 0.22, 0.27, 14);
    parts.wheel = wheel; parts.rim = rim;
    const lamp = new THREE.BoxGeometry(0.06, 0.32, 0.12);
    parts.lamp = lamp;
    geoCache.set(key, parts);
    return parts;
  }
  // optional: a downloaded car model used for every car (scaled to each car's size, repainted)
  let model = null;
  async function useModel(url) {
    const draco = new DRACOLoader().setDecoderPath("/node_modules/three/examples/jsm/libs/draco/gltf/");
    const gltf = await new GLTFLoader().setDRACOLoader(draco).loadAsync(url);
    const m = gltf.scene;
    m.rotation.x = Math.PI / 2; // glTF is y-up
    m.updateMatrixWorld(true);
    let box = new THREE.Box3().setFromObject(m);
    const size = box.getSize(new THREE.Vector3());
    const holder = new THREE.Group(); holder.add(m);
    if (size.y > size.x) holder.rotation.z = Math.PI / 2; // long axis along x
    const wrap = new THREE.Group(); wrap.add(holder);
    wrap.updateMatrixWorld(true);
    box = new THREE.Box3().setFromObject(wrap);
    const s2 = box.getSize(new THREE.Vector3()), ctr = box.getCenter(new THREE.Vector3());
    holder.position.set(-ctr.x, -ctr.y, -box.min.z);
    model = { wrap, size: s2 };
    m.traverse((o) => { if (o.isMesh) { o.castShadow = o.receiveShadow = true; } });
    return { size: s2.toArray(), names: (() => { const n = []; m.traverse((o) => o.isMesh && n.push(o.name + ":" + o.material?.name)); return n.slice(0, 40); })() };
  }
  function makeCar(c, seed) {
    const r = rnd(seed), p = paintFor(r), mat = paintMat(p);
    if (model) {
      const o = model.wrap.clone(true);
      o.traverse((m) => { if (m.isMesh && /body|paint/i.test(m.name + (m.material?.name || ""))) m.material = mat; });
      const outer = new THREE.Group(); outer.add(o);
      o.scale.set(c.L / model.size.x, c.Wd / model.size.y, c.Hh / model.size.z);
      outer.position.set(c.x, c.y, 0);
      outer.rotation.z = c.a + (c.flip ? Math.PI : 0);
      return outer;
    }
    const g = carGeos(c.L, c.Wd, c.Hh);
    const grp = new THREE.Group();
    const add = (geo, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; grp.add(o); return o; };
    add(g.body, mat); add(g.glass, glassMat); add(g.roof, mat);
    if (g.bed) add(g.bed, trimMat);
    const hl = c.L / 2, wx = hl - (g.kind === "pickup" ? 1.0 : 0.85), wy = c.Wd / 2 - 0.1;
    for (const sx of [-1, 1]) for (const sy of [-1, 1]) {
      add(g.wheel, tyreMat, sx * wx, sy * wy, 0.36);
      add(g.rim, rimMat, sx * wx, sy * (wy + 0.01), 0.36);
    }
    const lz = g.kind === "sedan" ? 0.62 : 0.85;
    for (const sy of [-1, 1]) { add(g.lamp, headMat, hl + 0.02, sy * (c.Wd / 2 - 0.3), lz); add(g.lamp, tailMat, -hl - 0.02, sy * (c.Wd / 2 - 0.3), lz); }
    // a parked car mostly sits facing into its space either way round
    grp.position.set(c.x, c.y, 0);
    grp.rotation.z = c.a + (c.flip ? Math.PI : 0);
    return grp;
  }

  const carLayer = new THREE.Group();
  scene.add(carLayer);
  const cam3 = new THREE.PerspectiveCamera(60, W / H, 0.3, 1500);

  function setLight(mode) {
    const day = mode !== "night";
    scene.environment = envDay;
    scene.environmentIntensity = mode === "night" ? 0.03 : mode === "overcast" ? 0.9 : 0.6;
    renderer.toneMappingExposure = mode === "night" ? 1.6 : mode === "overcast" ? 0.95 : 1.0;
    scene.background = new THREE.Color(mode === "night" ? 0x05070c : mode === "overcast" ? 0xb7bcc2 : 0x9cc0e6);
    hemi.intensity = mode === "night" ? 0.02 : mode === "overcast" ? 2.2 : mode === "lowsun" ? 0.7 : 0.9;
    hemi.color.set(mode === "overcast" ? 0xd6dade : 0xbfd4ea);
    sun.visible = mode === "noon" || mode === "lowsun";
    const el = mode === "lowsun" ? 11 : 62, az = mode === "lowsun" ? -100 : 200; // degrees; lowsun: from the west-ish, across the lot
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, R = 300, e = (el * Math.PI) / 180, a = (az * Math.PI) / 180;
    sun.position.set(cx + R * Math.cos(e) * Math.cos(a), cy + R * Math.cos(e) * Math.sin(a), R * Math.sin(e));
    sun.color.set(mode === "lowsun" ? 0xffc48a : 0xfff6e8);
    sun.intensity = mode === "lowsun" ? 2.6 : 3.2;
    for (const l of lampLights) { l.intensity = day ? 0 : 2600; l.castShadow = !day; }
    headMat.emissiveIntensity = 0;
    tailMat.emissiveIntensity = day ? 0 : 0.15;
    return { sun: sun.visible ? sun.position.clone() : null };
  }

  /** cam: { p:[x,y,z], f:[..], u:[..], fx } as in simCore; cars: [{x,y,a,L,Wd,Hh,moving}] */
  function render(cam, cars, mode = "noon", seedBase = 1) {
    while (carLayer.children.length) carLayer.remove(carLayer.children[0]);
    cars.forEach((c, i) => carLayer.add(makeCar(c, c.seed ?? seedBase * 7919 + i)));
    const lit = setLight(mode);
    cam3.fov = (2 * Math.atan(H / 2 / cam.fx) * 180) / Math.PI;
    cam3.aspect = W / H;
    cam3.position.set(...cam.p);
    cam3.up.set(...cam.u);
    cam3.lookAt(cam.p[0] + cam.f[0], cam.p[1] + cam.f[1], cam.p[2] + cam.f[2]);
    cam3.updateProjectionMatrix();
    renderer.render(scene, cam3);
    return { canvas, sun: lit.sun };
  }
  return { render, canvas, useModel };
}

function mergeGeometries(geos) {
  let n = 0;
  for (const g of geos) n += g.index ? g.index.count : g.attributes.position.count;
  const pos = new Float32Array(n * 3), nor = new Float32Array(n * 3);
  let o = 0;
  for (const g of geos) {
    const ng = g.index ? g.toNonIndexed() : g;
    pos.set(ng.attributes.position.array, o * 3); nor.set(ng.attributes.normal.array, o * 3);
    o += ng.attributes.position.count;
  }
  const out = new THREE.BufferGeometry();
  out.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  out.setAttribute("normal", new THREE.BufferAttribute(nor, 3));
  return out;
}
