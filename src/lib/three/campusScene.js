// A whole complex in 3D from OpenStreetMap data (see src/lib/osm.js):
// buildings at their real heights, roads at their real widths, parking lots
// and garages labelled, grass, water and trees. Units are metres
// (x east, z south, y up).
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { CAR_SIZE, LotScene, carParts, extrude, ribbon } from "./lotScene.js";
import { LEVEL_COLOR, occupancyLevel } from "../occupancySim.js";
import { toLocalBox } from "../osm.js";

// Map-app palettes. "site" is the complex's own buildings; "around" the
// neighbourhood (drawn closer to the ground colour so the complex stands out).
const THEMES = {
  dark: {
    bg: 0x0b111b, ground: 0x151c24, grass: 0x18301f, wood: 0x15291c, pitch: 0x1b3a26, water: 0x123150,
    road: 0x2b3540, roadMajor: 0x3d4855, roadEdge: 0x10161c, path: 0x26303a, rail: 0x4a5561,
    lot: 0x163352, lotEdge: 0x3b82c4, garage: 0x1d4f80, garageRoof: 0x2a6aa6,
    siteRoof: 0x6a7c92, siteWall: 0x4b5a6d, aroundRoof: 0x2e3946, aroundWall: 0x232c37,
    edge: 0x9fb2c8, tree: 0x24603b, trunk: 0x3d3022,
    hemi: [0xcfe0ff, 0x10141a, 1.9], sun: 1.6,
    lotLabel: "#1d70c2", buildingLabel: "rgba(15,23,32,0.82)", buildingText: "#dbe4ee", outline: 0xf59e0b,
  },
  light: {
    bg: 0xe9edf1, ground: 0xe4e8ec, grass: 0xcde6c3, wood: 0xb8dbb0, pitch: 0xbfe0b5, water: 0xa9d1f2,
    road: 0xffffff, roadMajor: 0xfff3c4, roadEdge: 0xcfd5dc, path: 0xf4efe6, rail: 0xb7bcc2,
    lot: 0xd3e4f7, lotEdge: 0x5b9bd8, garage: 0x9cc3ea, garageRoof: 0xbcd7f2,
    siteRoof: 0xfbfbfc, siteWall: 0xd5dbe3, aroundRoof: 0xeef0f3, aroundWall: 0xdfe3e8,
    edge: 0x8d99a6, tree: 0x7cc27f, trunk: 0x8a6b4a,
    hemi: [0xffffff, 0xaab3bd, 2.05], sun: 1.15,
    lotLabel: "#1d70c2", buildingLabel: "rgba(255,255,255,0.9)", buildingText: "#1f2937", outline: 0xe08a00,
  },
};

const TILT_POLAR = Math.PI * 0.46;
const FLAT_POLAR = 0.01; // (exactly straight down has no "up" on screen)

const MAJOR = /^(motorway|trunk|primary|secondary|tertiary)(_link)?$/;

export class CampusScene {
  constructor(canvas, { onPick = null, flat = false } = {}) {
    const small = Math.min(window.innerWidth, window.innerHeight) < 700;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, small ? 1.5 : 2));
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(42, 1, 1, 20000);
    this.controls = new OrbitControls(this.camera, canvas);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.09; // a short, smooth glide after the finger lifts
    // While the map is being moved: draw every frame, and hold back heavy
    // work (rebuilding the map with newly downloaded parts) until it stops.
    this.interacting = false;
    this.lastActive = 0;
    this.idleWaiters = [];
    this.controls.addEventListener("start", () => { this.interacting = true; this.lastActive = performance.now(); });
    this.controls.addEventListener("end", () => { this.interacting = false; this.lastActive = performance.now(); });
    // Like a map app. Computer: drag moves the map, scroll zooms; tilt and
    // turn with the right button (or Ctrl/⌘ + drag), or hold a button down
    // and scroll. Phone: one finger moves; two fingers zoom, tilt and turn.
    this.controls.mouseButtons = { LEFT: THREE.MOUSE.PAN, MIDDLE: THREE.MOUSE.DOLLY, RIGHT: THREE.MOUSE.ROTATE };
    this.controls.touches = { ONE: THREE.TOUCH.PAN, TWO: THREE.TOUCH.DOLLY_ROTATE };
    this.controls.screenSpacePanning = false; // move along the ground
    this.controls.minPolarAngle = 0;
    this.controls.addEventListener("end", () => this.onViewChange?.(this.view()));
    let lastView = 0;
    this.controls.addEventListener("change", () => {
      const now = performance.now();
      if (now - lastView > 400) { lastView = now; this.onViewChange?.(this.view()); }
    });
    canvas.addEventListener("contextmenu", (e) => e.preventDefault());
    // Two fingers twisting (sliding in opposite directions around each
    // other) turn the map with them, on top of pinch-zoom and tilt.
    let twist = null;
    const angleOf = (t) => Math.atan2(t[1].clientY - t[0].clientY, t[1].clientX - t[0].clientX);
    canvas.addEventListener("touchstart", (e) => { twist = e.touches.length === 2 ? angleOf(e.touches) : null; }, { passive: true });
    canvas.addEventListener("touchmove", (e) => {
      if (e.touches.length !== 2 || twist === null) return;
      const a = angleOf(e.touches);
      let d = a - twist;
      if (d > Math.PI) d -= 2 * Math.PI;
      if (d < -Math.PI) d += 2 * Math.PI;
      twist = a;
      if (Math.abs(d) > 0.002) this.turn(d);
    }, { passive: true });
    canvas.addEventListener("touchend", (e) => { twist = e.touches.length === 2 ? angleOf(e.touches) : null; }, { passive: true });
    // Safari on a Mac: the trackpad's rotate gesture.
    let gesture = 0;
    canvas.addEventListener("gesturestart", (e) => { e.preventDefault(); gesture = e.rotation || 0; });
    canvas.addEventListener("gesturechange", (e) => {
      e.preventDefault();
      const d = (((e.rotation || 0) - gesture) * Math.PI) / 180;
      gesture = e.rotation || 0;
      if (Math.abs(d) > 0.002) this.turn(d);
    });
    // A button held down (tracked here: not every browser reports it on
    // scroll events) turns scrolling into tilting.
    this.held = 0;
    canvas.addEventListener("pointerdown", (e) => { if (e.pointerType === "mouse") this.held += 1; }, true);
    const release = () => { this.held = 0; };
    window.addEventListener("pointerup", release, true);
    canvas.addEventListener("pointercancel", release, true);
    canvas.addEventListener("wheel", (e) => {
      if (!this.held && !e.buttons) return; // plain scroll: zoom (OrbitControls)
      e.preventDefault();
      e.stopImmediatePropagation();
      this.tilt(Math.sign(e.deltaY) * Math.min(0.15, Math.abs(e.deltaY) * 0.0012));
    }, { capture: true, passive: false });
    // 2D: looking straight down, no tilt (one finger only moves the map);
    // turning still works. 3D: tilted like a map app's 3D view.
    this.flat = flat;
    this.controls.maxPolarAngle = flat ? FLAT_POLAR : TILT_POLAR;
    this.controls.minDistance = 30;
    this.controls.maxDistance = 6000;
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x222222, 1);
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.sun.position.set(-0.5, 1, 0.35);
    this.scene.add(this.hemi, this.sun);
    this.root = new THREE.Group();
    this.labels = new THREE.Group();
    this.trip = new THREE.Group();
    this.live = new THREE.Group(); // live lots: every space and the cars in them
    this.guides = new Map(); // feed id -> { scene: LotScene (embedded), holder, key }
    this.guideRoot = new THREE.Group();
    this.car = new THREE.Group(); // "Your car" pin (kept when the map is redrawn)
    this.scene.add(this.root, this.labels, this.trip, this.live, this.guideRoot, this.car);
    this.tripData = null;
    this.themeName = "dark";
    this.theme = THEMES.dark;
    this.osm = null;
    this.onPick = onPick;
    if (import.meta.env?.DEV) window.__campusScene = this;
    this.pickables = [];
    this.flight = null;
    this.raycaster = new THREE.Raycaster();
    canvas.addEventListener("pointerdown", (e) => { this.down = [e.clientX, e.clientY]; });
    canvas.addEventListener("pointerup", (e) => {
      if (!this.down || Math.hypot(e.clientX - this.down[0], e.clientY - this.down[1]) > 5) return;
      this.pick(e, canvas);
    });
  }

  start() {
    this.running = true;
    let last = 0;
    const loop = (t) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
      if (document.hidden) return;
      // Every frame while moving (and a second after, for the glide);
      // a few frames a second when nothing moves, to save the battery.
      const busy = this.interacting || this.flight || this.pulse || this.guides.size > 0 || t - this.lastActive < 1200;
      if (!busy && t - last < 100) return;
      const dt = Math.min(0.1, (t - last) / 1000);
      last = t;
      if (this.flight) {
        const f = this.flight;
        f.t = Math.min(1, f.t + dt / f.dur);
        const k = f.t * f.t * (3 - 2 * f.t);
        this.camera.position.lerpVectors(f.fromPos, f.toPos, k);
        this.controls.target.lerpVectors(f.fromLook, f.toLook, k);
        if (f.t >= 1) this.flight = null;
      }
      if (this.pulse) {
        const p = this.pulse;
        p.t = (p.t + dt / 1.4) % 1;
        const k = 1 + p.t * 1.6;
        p.mesh.scale.set(k, 1, k);
        p.mesh.material.opacity = 0.7 * (1 - p.t);
        if (p.label) p.label.position.y = p.base + Math.abs(Math.sin(p.t * Math.PI)) * 2.5;
      }
      if (Math.abs((this.inset || 0) - (this.insetTarget || 0)) > 0.5) {
        this.inset = (this.inset || 0) + ((this.insetTarget || 0) - (this.inset || 0)) * 0.2;
        if (Math.abs(this.inset - this.insetTarget) <= 0.5) this.inset = this.insetTarget;
        this.applyInset();
        this.lastActive = t;
      }
      if (this.controls.update()) this.lastActive = t;
      if (!this.interacting && this.idleWaiters.length && t - this.lastActive > 250) {
        const waiting = this.idleWaiters.splice(0);
        for (const fn of waiting) fn();
      }
      for (const gd of this.guides.values()) { gd.scene.frame(dt); noFog(gd.holder); }
      this.keepInside();
      if (t - (this.lastDeclutter || 0) > 150) { this.lastDeclutter = t; this.declutter(); }
      this.renderer.render(this.scene, this.camera);
    };
    this.raf = requestAnimationFrame(loop);
  }

  stop() { this.running = false; cancelAnimationFrame(this.raf); }

  /** Run fn once the map is not being moved (now, if it is still). */
  whenIdle(fn) {
    if (!this.interacting && performance.now() - this.lastActive > 250) fn();
    else this.idleWaiters.push(fn);
  }

  /** 2D (straight down, no tilt) or 3D (tilted); glides to the new view. */
  setFlat(flat) {
    if (flat === this.flat) return;
    this.flat = flat;
    this.controls.maxPolarAngle = flat ? FLAT_POLAR : TILT_POLAR;
    const t = this.controls.target;
    const off = this.camera.position.clone().sub(t);
    const sph = new THREE.Spherical().setFromVector3(off);
    sph.phi = flat ? FLAT_POLAR : Math.atan2(0.6, 0.8);
    const toPos = t.clone().add(new THREE.Vector3().setFromSpherical(sph));
    this.flight = { t: 0, dur: 0.6, fromPos: this.camera.position.clone(), toPos, fromLook: t.clone(), toLook: t.clone() };
  }

  /** The parked car's pin at a point (local metres { x, y }), or none. */
  setCar(at, { fly = false } = {}) {
    for (const o of [...this.car.children]) { this.car.remove(o); o.material?.map?.dispose?.(); o.material?.dispose?.(); }
    if (!at) return;
    const label = mapLabel("Your car", { bg: "#2f76f6", fg: "#fff", badge: "🚗", badgeBg: "#ffffff", badgeFg: "#1d70c2" });
    label.sprite.material.fog = false;
    label.sprite.center.set(0.5, -0.35); // sits just above the spot, clear of the lot's own label
    label.sprite.position.set(at.x, 6, at.y);
    label.sprite.scale.set(label.aspect * 0.028, 0.028, 1);
    label.sprite.renderOrder = 30;
    label.sprite.userData.car = true;
    this.car.add(label.sprite);
    if (fly) this.flyTo({ x: at.x, z: at.y }, 160);
    this.lastActive = performance.now();
  }

  /** Tilt the view (radians; + looks more from the side). */
  tilt(d) {
    if (this.flat) return;
    const t = this.controls.target;
    const off = this.camera.position.clone().sub(t);
    const sph = new THREE.Spherical().setFromVector3(off);
    sph.phi = Math.max(this.controls.minPolarAngle + 0.01, Math.min(this.controls.maxPolarAngle, sph.phi + d));
    this.camera.position.copy(t).add(new THREE.Vector3().setFromSpherical(sph));
    this.camera.lookAt(t);
    this.lastActive = performance.now();
    this.onViewChange?.(this.view());
  }

  /** Turn the map (radians, clockwise on screen as the fingers turn). */
  turn(d) {
    const t = this.controls.target;
    const off = this.camera.position.clone().sub(t);
    off.applyAxisAngle(new THREE.Vector3(0, 1, 0), d);
    this.camera.position.copy(t).add(off);
    this.camera.lookAt(t);
    this.lastActive = performance.now();
  }

  /** Where the view is: its centre (local metres) and distance. */
  view() {
    const t = this.controls.target;
    return { x: t.x, y: t.z, distance: this.camera.position.distanceTo(t) };
  }

  // The view stays over the map (it fades out at its edge), and fine detail
  // is dropped when zoomed far out.
  keepInside() {
    const R = this.radius, pb = this.panBox;
    if (!R || !pb) return;
    const t = this.controls.target;
    const cx = Math.max(pb.minX, Math.min(pb.maxX, t.x)), cz = Math.max(pb.minY, Math.min(pb.maxY, t.z));
    if (cx !== t.x || cz !== t.z) {
      const dx = cx - t.x, dz = cz - t.z;
      t.x = cx; t.z = cz;
      this.camera.position.x += dx; this.camera.position.z += dz;
    }
    this.fitFog();
    const far = this.camera.position.distanceTo(t) > R * 1.4;
    if (this.detail) for (const o of this.detail) o.visible = !far;
  }

  resize(w, h) {
    if (!w || !h) return;
    this.size = { w, h };
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.applyInset();
  }

  /**
   * Pixels at the bottom covered by a panel (the phone sheet): the view's
   * centre moves up to the middle of what is still visible, gliding there.
   */
  setBottomInset(px, top = 0) {
    this.insetTop = Math.max(0, top || 0);
    this.insetBottom = Math.max(0, px || 0);
    // The view's centre moves by half the difference (glides there).
    this.insetTarget = this.insetBottom - this.insetTop;
    this.lastActive = performance.now();
  }

  applyInset() {
    const { w, h } = this.size || {};
    if (!w || !h) return;
    const k = Math.max(-h * 0.5, Math.min(this.inset || 0, h * 0.7));
    if (k > 0.5) this.camera.setViewOffset(w, h + k, 0, k, w, h);
    else if (k < -0.5) this.camera.setViewOffset(w, h - k, 0, 0, w, h);
    else this.camera.clearViewOffset();
    this.camera.updateProjectionMatrix();
  }

  /**
   * How far away to look from so a span (m) fits, with a margin, in the part
   * of the screen not covered by the search bars and the sheet (a narrow
   * phone needs to be much further away than a wide screen).
   */
  fitDistance(span, margin = 1.3) {
    const { w, h } = this.size || { w: 1, h: 1 };
    const visH = Math.max(0.25, (h - (this.insetTop || 0) - (this.insetBottom || 0)) / h);
    const fit = Math.min(visH, this.camera.aspect || 1);
    return (span * margin) / (2 * Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2)) * fit);
  }

  dispose() {
    for (const id of [...this.guides.keys()]) this.setLiveGuide(id, null);
    this.stop();
    this.controls.dispose();
    this.clear();
    this.renderer.dispose();
  }

  clear() {
    for (const g of [this.root, this.labels]) {
      for (const o of [...g.children]) {
        g.remove(o);
        o.traverse?.((c) => {
          c.geometry?.dispose?.();
          const mats = Array.isArray(c.material) ? c.material : c.material ? [c.material] : [];
          mats.forEach((m) => { m.map?.dispose?.(); m.dispose?.(); });
        });
      }
    }
    this.pickables = [];
  }

  /**
   * "Where are you going?": highlight the building, the parking options and
   * the walk from the chosen one. trip: { building, options:[{lot, from, to}], chosen } or null.
   */
  setTrip(trip, { fly = true } = {}) {
    this.tripData = trip;
    for (const o of [...this.trip.children]) {
      this.trip.remove(o);
      o.traverse?.((c) => { c.geometry?.dispose?.(); const m = c.material; (Array.isArray(m) ? m : m ? [m] : []).forEach((x) => { x.map?.dispose?.(); x.dispose?.(); }); });
    }
    if (!trip?.building) return;
    const b = trip.building;
    const geo = extrude(b, b.height + 0.3, 1);
    if (geo) {
      // Drawn over the ordinary building (no flicker where they coincide).
      const mat = (color, emissive) => new THREE.MeshLambertMaterial({ color, emissive, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
      this.trip.add(new THREE.Mesh(geo, [mat(0xfbbf24, 0x3a2a00), mat(0xf59e0b, 0x2a1a00)]));
    }
    const bc = centre(b.outer);
    const bl = mapLabel(b.name, { bg: "#f59e0b", fg: "#1c1917" });
    bl.sprite.position.set(bc.x, b.height + 10, bc.y);
    bl.sprite.scale.set(bl.aspect * 0.029, 0.029, 1);
    bl.sprite.renderOrder = 30;
    bl.sprite.userData.rank = 3;
    this.trip.add(bl.sprite);
    (trip.options || []).forEach((o, i) => {
      const isChosen = o === trip.chosen;
      const lot = o.lot;
      // A live lot shows its own spaces: no cover over it.
      const liveLot = [...this.guides.values()].some((gd) => gd.lotId === lot.id);
      const fill = !liveLot && (isChosen || !this.occ) ? flatGeo(lot, 1.2) : null;
      if (fill) {
        const m = new THREE.Mesh(fill, new THREE.MeshBasicMaterial({ color: isChosen ? 0x22c55e : 0x4ade80, transparent: true, opacity: isChosen ? 0.8 : 0.4, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -20, polygonOffsetUnits: -20 }));
        m.renderOrder = 20;
        this.trip.add(m);
      }
      const garage = this.osm?.buildings.find((x) => x.garage && x.name && x.name === lot.name);
      if (garage && isChosen) {
        const g = extrude(garage, garage.height + 0.4, 1);
        if (g) this.trip.add(new THREE.Mesh(g, new THREE.MeshLambertMaterial({ color: 0x22c55e, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 })));
      }
      const c = centre(lot.outer);
      // The chosen lot is named; the other options are short numbered pins.
      const live = this.occ?.get(lot.id);
      const free = live ? ` · ${live.free ? `${live.free} free` : "full"}` : "";
      const label = isChosen
        ? mapLabel(`${lot.name || "Parking"} · ${o.walkMinutes} min walk${free}`, { bg: "#16a34a", fg: "#fff", badge: String(i + 1), badgeBg: "#ffffff", badgeFg: "#15803d" })
        : mapLabel(`${o.walkMinutes} min${free}`, { bg: "#14532d", fg: "#dcfce7", badge: String(i + 1), badgeBg: "#22c55e", badgeFg: "#052e16", weight: 600 });
      const sc = isChosen ? 0.028 : 0.022;
      label.sprite.position.set(c.x, (garage?.height || 0) + (isChosen ? 12 : 8), c.y);
      label.sprite.scale.set(label.aspect * sc, sc, 1);
      label.sprite.renderOrder = isChosen ? 29 : 25;
      label.sprite.userData.rank = isChosen ? 2 : 1 - i / 10;
      label.sprite.userData.trip = o;
      this.trip.add(label.sprite);
    });
    // The walk: dotted line from the chosen lot to the building.
    const ch = trip.chosen;
    if (ch && ch.distance > 0) {
      // A row of footstep dots (lines are 1 px wide in WebGL: too thin to see).
      const len = Math.hypot(ch.to.x - ch.from.x, ch.to.y - ch.from.y);
      const n = Math.max(2, Math.round(len / 6));
      const dots = new THREE.InstancedMesh(new THREE.CircleGeometry(1.4, 16), new THREE.MeshBasicMaterial({ color: 0xf59e0b, depthWrite: false, side: THREE.DoubleSide }), n + 1);
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -Math.PI / 2);
      for (let k = 0; k <= n; k += 1) {
        const t = k / n;
        m4.compose(new THREE.Vector3(ch.from.x + (ch.to.x - ch.from.x) * t, 1.6, ch.from.y + (ch.to.y - ch.from.y) * t), q, new THREE.Vector3(1, 1, 1));
        dots.setMatrixAt(k, m4);
      }
      dots.renderOrder = 28;
      this.trip.add(dots);
    }
    radialFog(this.trip);
    // Ordinary labels near the trip step aside.
    if (fly) {
      const pts = [...b.outer, ...(ch ? ch.lot.outer : [])];
      const xs = pts.map((p) => p.x), zs = pts.map((p) => p.y);
      const span = Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs));
      // Into a camera lot (a space picked): closer, so its spaces, cars and
      // the route to the space read like the guide screen.
      const close = Boolean(trip.target);
      this.flyTo({ x: (Math.min(...xs) + Math.max(...xs)) / 2, z: (Math.min(...zs) + Math.max(...zs)) / 2 }, Math.max(ch ? (close ? 80 : 160) : 340, this.fitDistance(span, close ? 1.1 : 1.3)));
    }
  }

  setTheme(name) {
    if (name === this.themeName) return;
    this.themeName = name;
    this.theme = THEMES[name] || THEMES.dark;
    for (const gd of this.guides.values()) gd.scene.setTheme(name);
    if (this.osm) { this.build(); this.fitFog(); if (this.tripData) this.setTrip(this.tripData, { fly: false }); }
  }

  // The fog fades the map out by distance from its centre (see radialFog),
  // not from the camera: zoomed out, the complex sits on a soft round map
  // instead of a hard-edged slab.
  fitFog() {
    // In units of the downloaded area's half-size (1 = its edge). Zoomed
    // out: the last ~250 m fade into the background (no hard-edged slab).
    // Zoomed in, the view is full of map anyway: the fade narrows and moves
    // out, so buildings at the edge (drawn whole) stay visible.
    if (!this.scene.fog || !this.half) return;
    const k = Math.min(0.35, Math.max(0.08, 250 / Math.min(this.half.x, this.half.z)));
    const dist = this.camera.position.distanceTo(this.controls.target);
    const z = Math.min(1, Math.max(0.12, dist / (this.radius * 1.2)));
    this.scene.fog.near = 1 - k * z;
    this.scene.fog.far = 1 + 0.4 * (1 - z);
  }

  setData(osm, { fit = true } = {}) {
    this.osm = osm;
    this.build();
    if (fit) this.fit(true);
  }

  build() {
    this.clear();
    const t = this.theme, osm = this.osm;
    if (!osm) return;
    this.scene.background = new THREE.Color(t.bg);
    this.radius = this.mapRadius();
    this.controls.maxDistance = Math.max(400, this.radius * 3);
    this.camera.far = Math.max(8000, this.radius * 12);
    this.camera.updateProjectionMatrix();
    this.scene.fog = new THREE.Fog(t.bg, 1, 2);
    this.fitFog();
    this.detail = [];
    this.hemi.color.set(t.hemi[0]); this.hemi.groundColor.set(t.hemi[1]); this.hemi.intensity = t.hemi[2];
    this.sun.intensity = t.sun;
    const ground = new THREE.Mesh(new THREE.CircleGeometry(this.radius * 4, 96), new THREE.MeshBasicMaterial({ color: t.ground }));
    ground.rotation.x = -Math.PI / 2;
    ground.position.set(this.half.cx, -0.1, this.half.cz);
    this.root.add(ground);

    const flat = (polys, color, y, order) => {
      const geos = polys.map((p) => flatGeo(p, y)).filter(Boolean);
      if (!geos.length) return null;
      const mesh = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -order, polygonOffsetUnits: -order }));
      mesh.renderOrder = order;
      this.root.add(mesh);
      return mesh;
    };
    flat(osm.green.filter((g) => g.kind === "grass"), t.grass, 0.02, 1);
    flat(osm.green.filter((g) => g.kind === "wood"), t.wood, 0.03, 2);
    flat(osm.green.filter((g) => g.kind === "pitch"), t.pitch, 0.04, 3);
    flat(osm.water.filter((w) => w.outer), t.water, 0.05, 4);

    // Lines: rivers, rails, paths, roads (wider first, so junctions look clean).
    const lines = (items, width, color, y, order) => {
      const geos = [];
      for (const it of items) {
        const pts = it.line.map((p) => new THREE.Vector2(p.x, p.y));
        if (pts.length >= 2) geos.push(ribbon(pts, typeof width === "function" ? width(it) : width, y));
      }
      if (!geos.length) return;
      const mesh = new THREE.Mesh(mergeGeometries(geos.map((g) => { g.deleteAttribute("uv"); return g; })), new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -order, polygonOffsetUnits: -order }));
      mesh.renderOrder = order;
      this.root.add(mesh);
    };
    lines(osm.water.filter((w) => w.line), (w) => w.width, t.water, 0.05, 4);
    lines(osm.rails, 2.5, t.rail, 0.06, 5);
    lines(osm.paths, 2, t.path, 0.07, 6);
    lines(osm.roads, (r) => r.width + 1.6, t.roadEdge, 0.08, 7);
    lines(osm.roads.filter((r) => !MAJOR.test(r.kind)), (r) => r.width, t.road, 0.09, 8);
    lines(osm.roads.filter((r) => MAJOR.test(r.kind)), (r) => r.width, t.roadMajor, 0.095, 8);

    // Surface parking lots: flat, outlined, clickable.
    const lots = osm.parking.filter((p) => !p.space && (p.point || !/multi|underground|rooftop/.test(p.kind)));
    this.lotMesh = new Map();
    for (const lot of lots) {
      const mesh = flat([lot], t.lot, 0.12, 9);
      if (mesh) { mesh.userData.lot = lot; this.pickables.push(mesh); this.lotMesh.set(lot.id, mesh); }
    }
    const rims = lots.map((lot) => ribbon([...lot.outer, lot.outer[0]].map((p) => new THREE.Vector2(p.x, p.y)), 1.2, 0.15)).filter(Boolean);
    if (rims.length) {
      const rim = new THREE.Mesh(mergeGeometries(rims.map((g) => { if (g.getAttribute("uv")) g.deleteAttribute("uv"); return g; })),
        new THREE.MeshBasicMaterial({ color: t.lotEdge, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -10, polygonOffsetUnits: -10 }));
      rim.renderOrder = 10;
      this.root.add(rim);
    }
    const spaces = osm.parking.filter((p) => p.space);
    if (spaces.length) {
      const segs = [];
      for (const s of spaces) for (let i = 0; i < s.outer.length; i += 1) {
        const a = s.outer[i], b = s.outer[(i + 1) % s.outer.length];
        segs.push(new THREE.Vector3(a.x, 0.22, a.y), new THREE.Vector3(b.x, 0.22, b.y));
      }
      this.root.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(segs), new THREE.LineBasicMaterial({ color: this.themeName === "dark" ? 0xe2e8f0 : 0xffffff })));
    }

    // Buildings: one merged mesh for ordinary ones, garages apart (clickable).
    const ordinary = [], garages = [];
    for (const b of osm.buildings) {
      const c = buildingGeo(b);
      if (c) (b.garage ? garages : ordinary).push({ geo: c.geo.clone(), b, c });
    }
    if (ordinary.length) {
      // Roofs and walls coloured per vertex, so all buildings are one mesh
      // (one draw call) whatever their count. Buildings outside the
      // complex's outline are faded towards the ground colour.
      const site = [new THREE.Color(t.siteRoof), new THREE.Color(t.siteWall)];
      const around = [new THREE.Color(t.aroundRoof), new THREE.Color(t.aroundWall)];
      const geo = mergeGeometries(ordinary.map((o) => {
        const key = `${this.themeName}|${o.b.inComplex === false ? "a" : "s"}`;
        if (!o.c.painted.has(key)) o.c.painted.set(key, paintGroups(o.geo, o.b.inComplex === false ? around : site));
        return o.c.painted.get(key);
      }));
      const mesh = new THREE.Mesh(geo, new THREE.MeshLambertMaterial({ vertexColors: true }));
      mesh.userData.buildings = true;
      this.pickables.push(mesh);
      this.root.add(mesh);
      const edgeGeo = mergeGeometries(ordinary.map((o) => (o.c.edges ||= new THREE.EdgesGeometry(o.c.geo, 35))));
      const edges = new THREE.LineSegments(edgeGeo, new THREE.LineBasicMaterial({ color: t.edge, transparent: true, opacity: this.themeName === "dark" ? 0.22 : 0.35 }));
      this.root.add(edges);
      this.detail.push(edges);
    }
    for (const { geo, b } of garages) {
      const mesh = new THREE.Mesh(paintGroups(geo, [new THREE.Color(t.garageRoof), new THREE.Color(t.garage)]), new THREE.MeshLambertMaterial({ vertexColors: true }));
      const lot = osm.parking.find((p) => p.name && p.name === b.name) || { name: b.name, kind: "multi-storey", outer: b.outer, capacity: null };
      mesh.userData.lot = lot;
      this.pickables.push(mesh);
      this.root.add(mesh);
      // Roof cap coloured by occupancy (hidden until there is data).
      if (lot.id) {
        const capGeo = flatGeo(b, b.height + 0.25);
        if (capGeo) {
          const cap = new THREE.Mesh(capGeo, new THREE.MeshBasicMaterial({ color: t.garageRoof, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6 }));
          cap.visible = false;
          cap.userData.lot = lot;
          cap.userData.cap = true;
          this.root.add(cap);
          this.lotMesh.set(lot.id, cap);
        }
      }
      // Floor lines on the sides: it reads as a parking structure.
      const floors = Math.max(1, Math.round(b.height / 3));
      const segs = [];
      for (let f = 1; f < floors; f += 1) {
        const y = (b.height * f) / floors;
        for (let i = 0; i < b.outer.length; i += 1) {
          const p = b.outer[i], q = b.outer[(i + 1) % b.outer.length];
          segs.push(new THREE.Vector3(p.x, y, p.y), new THREE.Vector3(q.x, y, q.y));
        }
      }
      if (segs.length) this.root.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(segs), new THREE.LineBasicMaterial({ color: this.themeName === "dark" ? 0x9aa7b5 : 0x7b8794 })));
    }

    // Trees.
    if (osm.trees.length) {
      const n = osm.trees.length;
      const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.2, 0.3, 1, 6), new THREE.MeshLambertMaterial({ color: t.trunk }), n);
      const crown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshLambertMaterial({ color: t.tree, flatShading: true }), n);
      const m = new THREE.Matrix4();
      osm.trees.forEach((p, i) => {
        const s = 2.6 + ((i * 7919) % 100) / 100 * 1.6;
        m.compose(new THREE.Vector3(p.x, 1.6, p.y), new THREE.Quaternion(), new THREE.Vector3(1, 3.2, 1)); trunk.setMatrixAt(i, m);
        m.compose(new THREE.Vector3(p.x, 3 + s * 0.7, p.y), new THREE.Quaternion(), new THREE.Vector3(s, s * 0.9, s)); crown.setMatrixAt(i, m);
      });
      this.root.add(trunk, crown);
      this.detail.push(trunk, crown);
    }

    // The complex's outline on the ground.
    const rim = (osm.outline || []).map((o) => ribbon([...o.outer, o.outer[0]].map((p) => new THREE.Vector2(p.x, p.y)), 4, 0.3)).filter(Boolean);
    if (rim.length) {
      const mesh = new THREE.Mesh(mergeGeometries(rim.map((g) => { if (g.getAttribute("uv")) g.deleteAttribute("uv"); return g; })),
        new THREE.MeshBasicMaterial({ color: t.outline, transparent: true, opacity: 0.9, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -12, polygonOffsetUnits: -12 }));
      mesh.renderOrder = 12;
      this.root.add(mesh);
    }

    // Names of the complex's buildings (parking labels win when they overlap).
    const named = new Map();
    for (const b of osm.buildings) {
      if (!b.name || b.part || b.garage || b.inComplex === false) continue;
      const area = Math.abs(areaOf(b.outer));
      if (!named.has(b.name) || named.get(b.name).area < area) named.set(b.name, { b, area });
    }
    for (const { b, area } of named.values()) {
      const c = centre(b.outer);
      const label = mapLabel(b.name, { bg: t.buildingLabel, fg: t.buildingText, weight: 600 });
      label.sprite.position.set(c.x, b.height + 4, c.y);
      label.sprite.scale.set(label.aspect * 0.02, 0.02, 1);
      label.sprite.userData.building = b;
      label.sprite.userData.rank = -100000 + area;
      this.labels.add(label.sprite);
    }

    this.addLotLabels();
    radialFog(this.root);
    radialFog(this.labels);
    if (this.occ) this.paintOccupancy();
    this.hideLotsUnderGuides();
  }

  rebuildLive() { if (this.liveData) this.setLiveLots(this.liveData.lots, { target: this.liveData.target }); }

  // Parking labels: name (and capacity), or with occupancy data the free
  // spaces, coloured green / amber / red. Named lots, plus unnamed ones big
  // enough to matter when there is data.
  addLotLabels() {
    const t = this.theme, osm = this.osm, occ = this.occ, staff = this.staff, feeds = this.feeds || new Map();
    for (const sp of [...this.labels.children]) {
      if (!sp.userData.lot) continue;
      this.labels.remove(sp);
      sp.material.map?.dispose(); sp.material.dispose();
    }
    for (const lot of osm.parking) {
      if (lot.space) continue;
      const o = occ?.get(lot.id);
      // Staff see every lot (each can get a camera); drivers named or big ones.
      if (!lot.name && !(o && o.total >= 15) && !(staff && lot.id)) continue;
      const c = centre(lot.outer);
      const garage = /multi|underground|rooftop/.test(lot.kind);
      const bld = garage ? osm.buildings.find((b) => b.garage && b.name === lot.name) : null;
      const name = lot.name || (garage ? "Parking structure" : "Parking");
      let label;
      const addHint = staff && lot.id && !feeds.has(lot.id) ? "   + Add live feed" : "";
      if (o?.stale) {
        label = mapLabel(`${name}  no recent data`, { bg: LEVEL_COLOR.unknown, fg: "#fff", badge: "P", badgeFg: LEVEL_COLOR.unknown });
      } else if (o) {
        const level = occupancyLevel(o);
        label = mapLabel(`${o.test ? "● TEST  " : o.demo ? "● DEMO  " : o.live ? "● LIVE  " : ""}${name}  ${o.free ? `${o.free} free` : "Full"}${addHint}`, { bg: LEVEL_COLOR[level], fg: level === "filling" ? "#1c1917" : "#fff", badge: "P", badgeFg: LEVEL_COLOR[level] });
      } else {
        label = mapLabel(`${name}${lot.capacity ? `  ${lot.capacity}` : ""}${addHint}`, { bg: addHint ? "#166534" : t.lotLabel, fg: "#fff", badge: "P", badgeFg: addHint ? "#166534" : "#1d70c2" });
      }
      label.sprite.position.set(c.x, (bld?.height || 0) + 8, c.y);
      label.sprite.scale.set(label.aspect * 0.025, 0.025, 1);
      label.sprite.userData.lot = lot;
      label.sprite.userData.rank = (o?.live ? 5000 : 0) + (garage ? 2000 : 0) + (lot.name ? 1000 : 0) + (o?.total || lot.capacity || 0);
      this.labels.add(label.sprite);
    }
  }

  /** Occupancy per lot (Map id -> { free, total }) or null: colours and labels. */
  setOccupancy(occ, { staff = false, feeds = null } = {}) {
    this.occ = occ;
    this.staff = staff;
    this.feeds = feeds;
    if (!this.osm) return;
    this.paintOccupancy();
    if (this.tripData) this.setTrip(this.tripData, { fly: false });
  }

  /**
   * Live lots, space by space, as the driver guide shows them: each space
   * green (free), red (taken) or grey (not seen), cars in the taken ones,
   * and the space a driver is sent to highlighted with its name.
   * lots: [{ lotId, spaces: [{ id, label, poly, front, back, status }] }],
   * target: { spaceId, label, pulse (a ring pulses out of it: "did you park here?") } or null.
   */
  setLiveLots(lots, { target = null } = {}) {
    this.liveData = { lots, target };
    this.pulse = null;
    for (const o of [...this.live.children]) {
      this.live.remove(o);
      o.traverse?.((c) => { if (c.geometry && !c.userData.shared) c.geometry.dispose(); const m = c.material; (Array.isArray(m) ? m : m ? [m] : []).forEach((x) => { x.map?.dispose?.(); x.dispose?.(); }); });
    }
    if (!lots?.length) return;
    const COLORS = { free: new THREE.Color(0x22c55e), occupied: new THREE.Color(0xdc2626), unknown: new THREE.Color(0x64748b) };
    const fills = [], lines = [], cars = [];
    let targetSpace = null;
    for (const lot of lots) {
      for (const sp of lot.spaces) {
        const geo = flatGeo({ outer: sp.poly }, 0.3);
        if (geo) {
          const col = COLORS[sp.status] || COLORS.unknown;
          const g = geo.index ? geo.toNonIndexed() : geo;
          const n = g.getAttribute("position").count, arr = new Float32Array(n * 3);
          for (let i = 0; i < n; i += 1) arr.set([col.r, col.g, col.b], i * 3);
          g.setAttribute("color", new THREE.BufferAttribute(arr, 3));
          fills.push(g);
        }
        for (let i = 0; i < sp.poly.length; i += 1) {
          const a = sp.poly[i], b = sp.poly[(i + 1) % sp.poly.length];
          lines.push(new THREE.Vector3(a.x, 0.34, a.y), new THREE.Vector3(b.x, 0.34, b.y));
        }
        if (sp.status === "occupied") cars.push(sp);
        if (target && sp.id === target.spaceId) targetSpace = sp;
      }
    }
    if (fills.length) {
      const mesh = new THREE.Mesh(mergeGeometries(fills), new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, opacity: target?.pulse ? 0.4 : 0.85, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -14, polygonOffsetUnits: -14 }));
      mesh.renderOrder = 13;
      this.live.add(mesh);
    }
    if (lines.length) this.live.add(new THREE.LineSegments(new THREE.BufferGeometry().setFromPoints(lines), new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 })));
    if (cars.length) {
      // The same car as the driver guide, sized to the space, nose to its front.
      const parts = carParts();
      const PALETTE = [0xd4d7dc, 0x22252a, 0x8c929b, 0x2a4b7c, 0x8b1e24, 0xf1f1ef, 0x4b5320, 0x5a6470];
      const body = new THREE.InstancedMesh(parts.body, new THREE.MeshLambertMaterial({ color: 0xffffff }), cars.length);
      const dark = new THREE.InstancedMesh(parts.dark, new THREE.MeshLambertMaterial({ color: 0x15181c }), cars.length);
      body.geometry.userData.shared = true; dark.geometry.userData.shared = true;
      body.userData.shared = true; dark.userData.shared = true;
      const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
      cars.forEach((sp, i) => {
        const c = sp.poly.reduce((acc, p) => ({ x: acc.x + p.x / sp.poly.length, y: acc.y + p.y / sp.poly.length }), { x: 0, y: 0 });
        const len = Math.hypot(sp.back.x - sp.front.x, sp.back.y - sp.front.y);
        const w = Math.hypot(sp.poly[1].x - sp.poly[0].x, sp.poly[1].y - sp.poly[0].y);
        const k = Math.max(0.45, Math.min(1.1, Math.min(len / (CAR_SIZE.length + 0.6), w / (CAR_SIZE.width + 0.5))));
        // Car nose (+x) towards the space's front (the aisle side).
        q.setFromAxisAngle(up, -Math.atan2(sp.front.y - sp.back.y, sp.front.x - sp.back.x));
        m4.compose(new THREE.Vector3(c.x, 0.32, c.y), q, new THREE.Vector3(k, k, k));
        body.setMatrixAt(i, m4); dark.setMatrixAt(i, m4);
        let h = 0;
        for (const ch of String(sp.id)) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
        body.setColorAt(i, new THREE.Color(PALETTE[h % PALETTE.length]));
      });
      this.live.add(body, dark);
    }
    if (targetSpace) {
      const ask = Boolean(target.pulse); // "Did you park here?": yellow, so it can't be mistaken for a free (green) space
      const c = targetSpace.poly.reduce((acc, p) => ({ x: acc.x + p.x / targetSpace.poly.length, y: acc.y + p.y / targetSpace.poly.length }), { x: 0, y: 0 });
      const grow = (k) => targetSpace.poly.map((p) => ({ x: c.x + (p.x - c.x) * k, y: c.y + (p.y - c.y) * k }));
      const flat = (poly, y, color, order, extra = {}) => {
        const geo = flatGeo({ outer: poly }, y);
        if (!geo) return null;
        const m = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -24, polygonOffsetUnits: -24, ...extra }));
        m.renderOrder = order;
        if (extra.fog === false) m.material.userData.radialFog = true; // keep radialFog() from fogging it
        this.live.add(m);
        return m;
      };
      if (ask) {
        // Drawn over everything else on the lot (its own tiles and cars), unfogged, so the yellow stays bright.
        // (transparent at full opacity: three.js draws see-through layers after opaque ones, so only there does renderOrder put it on top)
        const top = { depthTest: false, depthWrite: false, fog: false, transparent: true, opacity: 1 };
        flat(grow(1.22), 0.48, 0x1c1917, 40, top); // dark border round the space
        flat(targetSpace.poly, 0.5, 0xfacc15, 41, top); // the space itself, solid yellow
      } else {
        flat(targetSpace.poly, 0.5, 0x4ade80, 26);
      }
      const label = mapLabel(ask ? `▼ ${target.label || targetSpace.label}` : target.label || targetSpace.label || "Your space",
        ask ? { bg: "#facc15", fg: "#1c1917", weight: 800 } : { bg: "#16a34a", fg: "#fff", weight: 800 });
      label.sprite.position.set(c.x, 6, c.y);
      label.sprite.scale.set(label.aspect * (ask ? 0.036 : 0.03), ask ? 0.036 : 0.03, 1);
      label.sprite.renderOrder = ask ? 43 : 31;
      if (ask) { label.sprite.center.set(0.5, -0.7); label.sprite.material.depthTest = false; label.sprite.material.fog = false; label.sprite.material.userData.radialFog = true; } // floats above the space, the arrow pointing down at it
      this.live.add(label.sprite);
      if (ask) {
        // A yellow ring that grows out of the space and fades, again and again; the label bobs above it.
        const ring = flatGeo({ outer: targetSpace.poly.map((p) => ({ x: p.x - c.x, y: p.y - c.y })) }, 0.55);
        if (ring) {
          const m = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.7, depthWrite: false, depthTest: false, fog: false, side: THREE.DoubleSide }));
          m.position.set(c.x, 0, c.y);
          m.renderOrder = 39;
          m.material.userData.radialFog = true;
          this.live.add(m);
          this.pulse = { mesh: m, t: 0, label: label.sprite, base: 6 };
        }
      }
    }
    radialFog(this.live);
  }

  /**
   * A live lot drawn as its driver guide draws it (the picture's ground,
   * painted lines, islands, trees, every space free or taken, 3D cars, the
   * entrance, the route preview car to the chosen space), placed on the lot.
   * g: { lot (plan, from the camera), features, sceneImages, rect, statuses,
   *      cars, placement {pcx,pcy,cx,cy,angle,scale,flip}, route, target }.
   * null removes it.
   */
  setLiveGuide(id, g) {
    let gd = this.guides.get(id);
    if (!g) {
      if (gd) { this.guideRoot.remove(gd.holder); gd.scene.dispose(); this.guides.delete(id); this.hideLotsUnderGuides(); }
      return;
    }
    if (!gd) {
      const scene = new LotScene(null, { embedded: this.renderer });
      scene.setTheme(this.themeName);
      const holder = new THREE.Group(), scaler = new THREE.Group();
      scaler.add(scene.scene);
      holder.add(scaler);
      this.guideRoot.add(holder);
      gd = { scene, holder, scaler, key: "" };
      this.guides.set(id, gd);
    }
    // Built by hand: drawn on the real lots, which stay visible under it.
    if (gd.lotId !== g.lotId || gd.keepLot !== Boolean(g.keepLot)) { gd.lotId = g.lotId; gd.keepLot = Boolean(g.keepLot); this.hideLotsUnderGuides(); }
    const sc = gd.scene;
    const lotKey = [g.lot, g.features, g.sceneImages, g.rect];
    if (!gd.lotKey || lotKey.some((v, i) => v !== gd.lotKey[i])) { gd.lotKey = lotKey; sc.setLot({ lot: g.lot, features: g.features, sceneImages: g.sceneImages, rect: g.rect }); }
    if (gd.statuses !== g.statuses) { gd.statuses = g.statuses; sc.setStatuses(g.statuses); sc.setCars(g.cars || []); }
    sc.setRoute(g.route || [], g.target || null, { live: false });
    // Plan (lot units x m metres inside the scene) -> campus metres.
    const pl = g.placement, m = sc.m || 1, k = pl.scale / m;
    const kx = (pl.sx ?? pl.scale) / m, kz = (pl.sy ?? pl.scale) / m;
    // A little above the map's flat surfaces (they are drawn pulled forward).
    gd.holder.position.set(pl.cx, 0.9, pl.cy);
    gd.holder.rotation.set(0, -pl.angle, 0);
    gd.scaler.scale.set(pl.flip ? -kx : kx, k, kz);
    sc.scene.position.set(-pl.pcx * m, 0, -pl.pcy * m);
  }

  // A lot drawn by its live guide: the plain lot surface under it is hidden.
  hideLotsUnderGuides() {
    const under = new Set([...this.guides.values()].filter((gd) => !gd.keepLot).map((gd) => gd.lotId));
    for (const [id, mesh] of this.lotMesh || []) if (!mesh.userData.cap) mesh.visible = !under.has(id);
  }

  /** Where a lot is on screen (CSS pixels in the canvas), or null if not in view. */
  screenOf(lot) {
    if (!lot?.outer?.length) return null;
    const c = centre(lot.outer);
    const garage = /multi|underground|rooftop/.test(lot.kind || "") ? this.osm?.buildings.find((b) => b.garage && b.name === lot.name) : null;
    const v = new THREE.Vector3(c.x, (garage?.height || 0) + 2, c.y).project(this.camera);
    if (v.z > 1 || Math.abs(v.x) > 1.2 || Math.abs(v.y) > 1.2) return null;
    const el = this.renderer.domElement;
    return { x: (v.x * 0.5 + 0.5) * el.clientWidth, y: (-v.y * 0.5 + 0.5) * el.clientHeight };
  }

  paintOccupancy() {
    const t = this.theme, occ = this.occ;
    for (const [id, mesh] of this.lotMesh || []) {
      const o = occ?.get(id);
      if (mesh.userData.cap) {
        mesh.visible = Boolean(o);
        if (o) mesh.material.color.set(LEVEL_COLOR[occupancyLevel(o)]);
        continue;
      }
      mesh.material.color.set(t.lot);
      // Live lots show every space instead: the lot itself stays neutral.
      if (o && !o.live) mesh.material.color.lerp(new THREE.Color(LEVEL_COLOR[occupancyLevel(o)]), this.themeName === "dark" ? 0.55 : 0.5);
    }
    this.addLotLabels();
    radialFog(this.labels);
  }

  /** Radius (m) of the downloaded area around the map's origin (its centre). */
  mapRadius() {
    // The loaded area (in local metres; it grows as more of a big place is
    // loaded) fades at its edge; the view can move over the whole place.
    const o = this.osm;
    const b = o?.bounds;
    let box;
    if (b && Number.isFinite(b.minlat)) {
      const m = o.margin || 0;
      const kx = 111320 * Math.cos((((b.minlat + b.maxlat) / 2) * Math.PI) / 180);
      const hx = ((b.maxlon - b.minlon) / 2) * kx + m, hz = ((b.maxlat - b.minlat) / 2) * 110540 + m;
      box = { minX: -hx, maxX: hx, minY: -hz, maxY: hz };
      for (const l of o.loaded || []) {
        const q = toLocalBox(b, l);
        box = { minX: Math.min(box.minX, q.minX), maxX: Math.max(box.maxX, q.maxX), minY: Math.min(box.minY, q.minY), maxY: Math.max(box.maxY, q.maxY) };
      }
      this.panBox = o.full ? toLocalBox(b, o.full) : box;
      this.panBox = { minX: Math.min(this.panBox.minX, box.minX), maxX: Math.max(this.panBox.maxX, box.maxX), minY: Math.min(this.panBox.minY, box.minY), maxY: Math.max(this.panBox.maxY, box.maxY) };
    } else {
      const e = this.extent();
      const hx = e.w / 2 + Math.abs(e.cx), hz = e.h / 2 + Math.abs(e.cz);
      box = { minX: -hx, maxX: hx, minY: -hz, maxY: hz };
      this.panBox = box;
    }
    this.loadedBox = box;
    this.half = { x: (box.maxX - box.minX) / 2, z: (box.maxY - box.minY) / 2, cx: (box.maxX + box.minX) / 2, cz: (box.maxY + box.minY) / 2 };
    RF_BOX.value.set(this.half.cx, this.half.cz, this.half.x, this.half.z);
    return Math.max(this.half.x, this.half.z);
  }

  // Labels that would overlap on screen are hidden; bigger lots and garages
  // win. Zooming in shows more of them.
  declutter() {
    const w = this.renderer.domElement.clientWidth, h = this.renderer.domElement.clientHeight;
    if (!w || !h || (!this.labels.children.length && !this.trip.children.length)) return;
    const placed = [];
    const v = new THREE.Vector3();
    const px = 1 / (2 * Math.tan((this.camera.fov * Math.PI) / 360));
    // Trip labels first (the building and the chosen lot always show), then
    // the map's own labels by rank.
    const trip = this.trip.children.filter((c) => c.isSprite).sort((a, b) => (b.userData.rank || 0) - (a.userData.rank || 0));
    const items = [...trip, ...[...this.labels.children].sort((a, b) => (b.userData.rank || 0) - (a.userData.rank || 0))];
    for (const sp of items) {
      v.copy(sp.position).project(this.camera);
      const x = (v.x * 0.5 + 0.5) * w, y = (-v.y * 0.5 + 0.5) * h;
      // Screen size of a fixed-size sprite: scale / (2 tan(fov/2)) of the view height.
      const lh = sp.scale.y * h * px, lw = sp.scale.x * h * px;
      // Roomy spacing (a calm map), fully on screen, clear of the corner
      // buttons and the attribution.
      const box = [x - lw / 2 - 10, y - lh / 2 - 8, x + lw / 2 + 10, y + lh / 2 + 8];
      const onScreen = v.z < 1 && x - lw / 2 > 4 && x + lw / 2 < w - 4 && y - lh / 2 > 4 && y + lh / 2 < h - 22 && !(x + lw / 2 > w - 100 && y - lh / 2 < 56);
      const always = sp.parent === this.trip && (sp.userData.rank || 0) >= 2;
      const free = always || (onScreen && !placed.some((q) => box[0] < q[2] && q[0] < box[2] && box[1] < q[3] && q[1] < box[3]));
      sp.visible = free;
      if (free) placed.push(box);
    }
  }

  extent() {
    const pts = [...this.osm.buildings.flatMap((b) => b.outer), ...this.osm.parking.flatMap((p) => p.outer)];
    if (!pts.length) return { cx: 0, cz: 0, w: 500, h: 500 };
    const xs = pts.map((p) => p.x), zs = pts.map((p) => p.y);
    const x0 = Math.min(...xs), x1 = Math.max(...xs), z0 = Math.min(...zs), z1 = Math.max(...zs);
    return { cx: (x0 + x1) / 2, cz: (z0 + z1) / 2, w: x1 - x0, h: z1 - z0 };
  }

  fit(snap = false) {
    // The complex itself when it has an outline, else the whole map.
    // Only the part of the outline inside the downloaded area (a university
    // outline can take in an airport and farms far away).
    const lb = this.loadedBox;
    const pts = (this.osm.outline || []).flatMap((o) => o.outer).map((q) => ({ x: Math.max(lb.minX, Math.min(lb.maxX, q.x)), y: Math.max(lb.minY, Math.min(lb.maxY, q.y)) }));
    let cx = this.half.cx, cz = this.half.cz, w = this.half.x * 1.7, h = this.half.z * 1.7;
    if (pts.length) {
      const xs = pts.map((p) => p.x), zs = pts.map((p) => p.y);
      cx = (Math.min(...xs) + Math.max(...xs)) / 2; cz = (Math.min(...zs) + Math.max(...zs)) / 2;
      w = Math.min(w, Math.max(...xs) - Math.min(...xs) + 160); h = Math.min(h, Math.max(...zs) - Math.min(...zs) + 160);
    }
    const dist = Math.max(w / Math.max(0.6, this.camera.aspect), h) * 1.15 + 40;
    this.flyTo({ x: cx, z: cz }, Math.max(150, dist), snap);
  }

  /** Fly to a point (metres), from `dist` away, tilted like a map app. */
  flyTo(target, dist = 250, snap = false) {
    const toLook = new THREE.Vector3(target.x, 0, target.z);
    // Keep the way the map is turned; 2D looks straight down.
    const off = this.camera.position.clone().sub(this.controls.target);
    const sph = new THREE.Spherical().setFromVector3(off.lengthSq() ? off : new THREE.Vector3(0, 0.8, 0.6));
    sph.radius = dist;
    sph.phi = this.flat ? FLAT_POLAR : Math.atan2(0.6, 0.8);
    const toPos = toLook.clone().add(new THREE.Vector3().setFromSpherical(sph));
    if (snap) { this.camera.position.copy(toPos); this.controls.target.copy(toLook); this.controls.update(); return; }
    this.flight = { t: 0, dur: 1.1, fromPos: this.camera.position.clone(), toPos, fromLook: this.controls.target.clone(), toLook };
  }

  flyToLot(lot) {
    const c = centre(lot.outer);
    const xs = lot.outer.map((p) => p.x), zs = lot.outer.map((p) => p.y);
    this.flyTo({ x: c.x, z: c.y }, Math.max(90, this.fitDistance(Math.max(...xs) - Math.min(...xs), 1.25), this.fitDistance(Math.max(...zs) - Math.min(...zs), 1.25)));
  }

  pick(e, canvas) {
    const r = canvas.getBoundingClientRect();
    const ndc = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, -((e.clientY - r.top) / r.height) * 2 + 1);
    this.raycaster.setFromCamera(ndc, this.camera);
    // Staff placing a point (a lot's entrance): the spot on the ground, nothing else.
    if (this.onGround) {
      const pt = new THREE.Vector3();
      if (this.raycaster.ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 1, 0), 0), pt)) this.onGround({ x: pt.x, y: pt.z });
      return;
    }
    const hit = this.raycaster.intersectObjects([...this.car.children, ...this.trip.children.filter((c) => c.isSprite), ...this.pickables, ...this.labels.children], false)[0];
    if (hit?.object?.userData?.car) { this.onPickCar?.(); return; }
    if (hit?.object?.userData?.trip) { this.onPickTrip?.(hit.object.userData.trip); return; }
    const lot = hit?.object?.userData?.lot;
    if (lot) { this.flyToLot(lot); this.onPick?.(lot); return; }
    let building = hit?.object?.userData?.building;
    if (!building && hit?.object?.userData?.buildings) {
      // The merged mesh: the building under the hit point (the tallest if
      // several stack there).
      const pt = { x: hit.point.x, y: hit.point.z };
      building = this.osm.buildings.filter((b) => !b.garage && insidePoly(pt, b.outer)).sort((a, b) => (a.part - b.part) || b.height - a.height)[0];
      if (building?.part) building = this.osm.buildings.find((b) => !b.part && !b.garage && insidePoly(pt, b.outer)) || building;
    }
    if (building) this.onPick?.({ building });
  }
}

// A building's 3D shape (and its coloured copies and edges) is made once
// and reused when the map is redrawn (more of a big place loaded, theme).
const GEO_CACHE = new WeakMap();
function buildingGeo(b) {
  if (GEO_CACHE.has(b)) return GEO_CACHE.get(b);
  const geo = extrude(b, Math.max(1, b.height - (b.minHeight || 0)), 1);
  if (geo && b.minHeight) geo.translate(0, b.minHeight, 0);
  const c = geo ? { geo, painted: new Map(), edges: null } : null;
  GEO_CACHE.set(b, c);
  return c;
}

// Non-indexed extrusion with groups (0 caps, 1 sides) -> colour attribute.
// Walls darken towards the ground (cheap ambient occlusion), so buildings
// read as solid volumes rather than flat cut-outs.
function paintGroups(geo, colors) {
  const g = geo.index ? geo.toNonIndexed() : geo;
  const pos = g.getAttribute("position");
  const n = pos.count;
  let base = Infinity;
  for (let i = 0; i < n; i += 1) base = Math.min(base, pos.getY(i));
  const col = new Float32Array(n * 3);
  const groups = g.groups.length ? g.groups : [{ start: 0, count: n, materialIndex: 0 }];
  for (const gr of groups) {
    const c = colors[gr.materialIndex] || colors[0];
    for (let i = gr.start; i < Math.min(n, gr.start + gr.count); i += 1) {
      const k = gr.materialIndex === 1 ? 0.6 + 0.4 * Math.min(1, (pos.getY(i) - base) / 14) : 1;
      col.set([c.r * k, c.g * k, c.b * k], i * 3);
    }
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.clearGroups();
  if (g.getAttribute("uv")) g.deleteAttribute("uv");
  return g;
}

// Fog by position on the map instead of distance from the camera: the map
// fades softly into the background at the edge of the downloaded area (a
// rounded rectangle, the area's half-size in RF_BOX), at any zoom.
const RF_BOX = { value: new THREE.Vector4(0, 0, 1000, 1000) }; // centre x, z; half-size x, z
function radialFog(group) {
  group.traverse((o) => {
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) {
      if (m.userData.radialFog) continue;
      m.userData.radialFog = true;
      m.fog = true;
      const sprite = m.isSpriteMaterial;
      m.onBeforeCompile = (shader) => {
        shader.uniforms.rfBox = RF_BOX;
        const depth = "vec2 rfQ = abs(rfXZ - rfBox.xy) / rfBox.zw; vFogDepth = pow(pow(rfQ.x, 4.0) + pow(rfQ.y, 4.0), 0.25);";
        shader.vertexShader = "uniform vec4 rfBox;\n" + shader.vertexShader.replace("#include <fog_vertex>", sprite
          ? `#ifdef USE_FOG\n vec2 rfXZ = (modelMatrix * vec4(0.0, 0.0, 0.0, 1.0)).xz; ${depth}\n#endif`
          : `#ifdef USE_FOG
  vec4 rfWorld = vec4(transformed, 1.0);
  #ifdef USE_INSTANCING
    rfWorld = instanceMatrix * rfWorld;
  #endif
  vec2 rfXZ = (modelMatrix * rfWorld).xz;
  ${depth}
#endif`);
      };
      m.customProgramCacheKey = () => (sprite ? "radialFogSprite" : "radialFog");
      m.needsUpdate = true;
    }
  });
}

// Map labels: a rounded pill, optionally with a round badge (P, 1, 2…).
function mapLabel(text, { bg = "#0f172a", fg = "#fff", badge = "", badgeBg = "#ffffff", badgeFg = "#1d70c2", weight = 700 } = {}) {
  const c = document.createElement("canvas");
  const x = c.getContext("2d");
  const H = 64, pad = 22, font = `${weight} 34px ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif`;
  x.font = font;
  const bw = badge ? 46 : 0;
  const w = Math.ceil(x.measureText(text).width) + pad * 2 + (badge ? bw + 4 : 0);
  c.width = w + 8; c.height = H + 8;
  x.font = font;
  x.shadowColor = "rgba(0,0,0,0.35)"; x.shadowBlur = 6; x.shadowOffsetY = 2;
  x.fillStyle = bg;
  x.beginPath(); x.roundRect(4, 2, w, H, H / 2); x.fill();
  x.shadowColor = "transparent";
  if (badge) {
    x.fillStyle = badgeBg;
    x.beginPath(); x.arc(4 + 9 + bw / 2, 2 + H / 2, bw / 2, 0, Math.PI * 2); x.fill();
    x.fillStyle = badgeFg; x.font = `800 30px ui-sans-serif, system-ui, sans-serif`;
    x.textAlign = "center"; x.textBaseline = "middle";
    x.fillText(badge, 4 + 9 + bw / 2, 2 + H / 2 + 1);
    x.font = font;
  }
  x.fillStyle = fg; x.textAlign = "left"; x.textBaseline = "middle";
  x.fillText(text, 4 + pad + (badge ? bw - 6 : 0), 2 + H / 2 + 1);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: texture, depthTest: false, transparent: true, sizeAttenuation: false }));
  sprite.renderOrder = 20;
  return { sprite, texture, aspect: c.width / c.height };
}

// The embedded lots are not faded by the map's edge fog (they are always
// near the middle of what is looked at).
function noFog(group) {
  group.traverse((o) => {
    // Bounds of moved/instanced parts are not reliable here: always draw.
    o.frustumCulled = false;
    const mats = Array.isArray(o.material) ? o.material : o.material ? [o.material] : [];
    for (const m of mats) if (m.fog) { m.fog = false; m.needsUpdate = true; }
  });
}

function areaOf(p) {
  let a = 0;
  for (let i = 0; i < p.length; i += 1) { const q = p[(i + 1) % p.length]; a += p[i].x * q.y - q.x * p[i].y; }
  return a / 2;
}

function insidePoly(pt, poly) {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const a = poly[i], b = poly[j];
    if ((a.y > pt.y) !== (b.y > pt.y) && pt.x < ((b.x - a.x) * (pt.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
}

function centre(poly) {
  return { x: poly.reduce((s, p) => s + p.x, 0) / poly.length, y: poly.reduce((s, p) => s + p.y, 0) / poly.length };
}

// A flat polygon (with holes) on the ground at height y.
function flatGeo(poly, y) {
  if (!poly.outer || poly.outer.length < 3) return null;
  const shape = new THREE.Shape(poly.outer.map((p) => new THREE.Vector2(p.x, -p.y)));
  for (const h of poly.holes || []) if (h.length >= 3) shape.holes.push(new THREE.Path(h.map((p) => new THREE.Vector2(p.x, -p.y))));
  const geo = new THREE.ShapeGeometry(shape);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, y, 0);
  geo.deleteAttribute("uv");
  geo.deleteAttribute("normal");
  return geo;
}
