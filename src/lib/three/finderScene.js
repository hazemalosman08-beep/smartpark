import * as T from "three";
import { carParts, extrude } from "./lotScene.js";
import { parkedScale } from "./parkingFit.js";
import { angle, bearingToCar, inFrame, radians } from "../finder.js";

const center = (p) => p.reduce(([x, z], [a, b]) => [x + a / p.length, z + b / p.length], [0, 0]);
const v = (p, h = 0) => new T.Vector3(p[0], h, p[1]);
const box = (color, opts = {}) => new T.MeshStandardMaterial({ color, ...opts });
const flat = (color, opts = {}) => new T.MeshBasicMaterial({ color, ...opts });
const clamp = (x, a, b) => Math.max(a, Math.min(x, b));
const pos = (x, y, z, rx = 0, ry = 0, rz = 0, sx = 1, sy = 1, sz = 1) =>
  new T.Matrix4().compose(
    new T.Vector3(x, y, z),
    new T.Quaternion().setFromEuler(new T.Euler(rx, ry, rz)),
    new T.Vector3(sx, sy, sz),
  );
function glowTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 96;
  const c = canvas.getContext("2d"),
    g = c.createRadialGradient(48, 48, 0, 48, 48, 48);
  g.addColorStop(0, "#fff");
  g.addColorStop(0.4, "#ffffff60");
  g.addColorStop(1, "#ffffff00");
  c.fillStyle = g;
  c.fillRect(0, 0, 96, 96);
  return new T.CanvasTexture(canvas);
}

export function createFinderScene(el, car, hud) {
  const renderer = new T.WebGLRenderer({
    canvas: el,
    antialias: true,
    alpha: false,
    powerPreference: "low-power",
  });
  const scene = new T.Scene(),
    camera = new T.PerspectiveCamera(61, 1, 0.12, 1600);
  renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
  const { layout, simulated, plan } = car;
  const motion = !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const { rows, buildings, target } = layout;
  const path = plan?.path?.map((p) => inFrame(layout.frame, p)) || [];
  const road = path.length > 1 ? path.at(-1) : null;
  const all = [...rows.flat(), ...path],
    xs = all.map((p) => p[0]),
    zs = all.map((p) => p[1]);
  const x0 = Math.min(...xs),
    x1 = Math.max(...xs),
    z0 = Math.min(...zs),
    z1 = Math.max(...zs);
  const add = (geo, mat, x = 0, y = 0, z = 0) => {
    const mesh = new T.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    scene.add(mesh);
    return mesh;
  };
  const batch = (geo, mat, items) => {
    const mesh = new T.InstancedMesh(geo, mat, items.length);
    items.forEach(([m, color], i) => {
      mesh.setMatrixAt(i, m);
      if (color != null) mesh.setColorAt(i, new T.Color(color));
    });
    scene.add(mesh);
    return mesh;
  };
  const glow = glowTexture();
  const light = new T.DirectionalLight(0xffe1b6, 2.6);
  light.position.set(-18, 25, -15);
  scene.add(light);
  scene.add(new T.HemisphereLight(0xc7dbff, 0x8791ae, 2.2));
  scene.fog = new T.FogExp2(0x879ab0, 0.0042);
  const sky = add(
    new T.SphereGeometry(1100, 32, 24),
    new T.ShaderMaterial({
      side: T.BackSide,
      depthWrite: false,
      vertexShader: `varying vec3 dir;void main(){dir=position;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `varying vec3 dir;void main(){
    vec3 d=normalize(dir);float t=max(0.,d.y);
    vec3 color=mix(vec3(.99,.73,.57),vec3(.39,.53,.72),smoothstep(0.,.22,t));
    color=mix(color,vec3(.045,.12,.23),smoothstep(.1,.67,t));
    color+=vec3(1.,.55,.19)*pow(max(0.,dot(d,normalize(vec3(.6,.035,-.8)))),24.)*.55;
    gl_FragColor=vec4(color,1.);
   }`,
    }),
  );
  const ground = document.createElement("canvas");
  ground.width = ground.height = 256;
  const g = ground.getContext("2d");
  g.fillStyle = "#313f50";
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 16000; i++) {
    g.fillStyle = i % 2 ? "#00000029" : "#ffffff12";
    g.fillRect((i * 967.57) % 256, (i * i * 0.3475) % 256, 1, 1);
  }
  const asphalt = new T.CanvasTexture(ground);
  asphalt.colorSpace = T.SRGBColorSpace;
  asphalt.wrapS = asphalt.wrapT = T.RepeatWrapping;
  asphalt.repeat.set(160, 160);
  add(new T.PlaneGeometry(1600, 1600), box(0xffffff, { map: asphalt })).rotation.x = -Math.PI / 2;
  const blocks = [],
    grilles = [],
    highlight = [],
    marks = [],
    panels = [],
    shadows = [],
    cars = [],
    lights = [],
    rims = [];
  const dark = [0x415575, 0xe4e9ee, 0x827c85, 0x292e42, 0xb45252, 0x8eacce, 0x516781, 0xabb9cb];
  rows.forEach((row, i) => {
    if (row.length < 3) return;
    const [x, z] = center(row),
      chosen = i === target;
    for (let j = 0; j < row.length; j++) {
      const a = row[j],
        b = row[(j + 1) % row.length],
        dx = b[0] - a[0],
        dz = b[1] - a[1];
      (chosen ? highlight : marks).push([
        pos(
          (a[0] + b[0]) / 2,
          chosen ? 0.052 : 0.016,
          (a[1] + b[1]) / 2,
          0,
          -Math.atan2(dz, dx),
          0,
          Math.hypot(dx, dz),
          0.012,
          chosen ? 0.16 : 0.082,
        ),
      ]);
    }
    if (!chosen && (!simulated || !layout.parked?.includes(i))) return;
    // Imported rows need not start with their short edge.
    const j =
      Math.hypot(row[1][0] - row[0][0], row[1][1] - row[0][1]) >
      Math.hypot(row[2][0] - row[1][0], row[2][1] - row[1][1])
        ? 1
        : 0;
    const a = row[j],
      b = row[j + 1];
    const heading = Math.atan2(z - (a[1] + b[1]) / 2, x - (a[0] + b[0]) / 2);
    const k = parkedScale({ poly: row.map(([x, y]) => ({ x, y })), centroid: { x, y: z }, heading });
    const m = pos(x, 0, z, 0, -heading, 0, k, k, k);
    cars.push([m, chosen ? 0x37f0bf : dark[(i * 17 + 3) % dark.length]]);
    shadows.push([m.clone().multiply(pos(0, 0.06, 0, -Math.PI / 2, 0, 0, 7, 3.8, 1))]);
    grilles.push([m.clone().multiply(pos(2.327, 0.47, 0, 0, 0, 0, 0.055, 0.17, 1.12))]);
    grilles.push([m.clone().multiply(pos(-2.35, 0.51, 0, 0, 0, 0, 0.05, 0.18, 0.54))]);
    for (const sign of [-1, 1]) {
      grilles.push([m.clone().multiply(pos(0.25, 1.031, sign * 0.912, 0, 0, 0, 0.23, 0.11, 0.22))]);
      lights.push([m.clone().multiply(pos(-2.35, 0.69, sign * 0.616, 0, 0, 0, 0.048, 0.139, 0.45)), 0xff5545]);
      lights.push([m.clone().multiply(pos(2.29, 0.73, sign * 0.59, 0, 0, 0, 0.09, 0.112, 0.49)), 0xfff5c9]);
      for (const wx of [-1.4, 1.35]) rims.push([m.clone().multiply(pos(wx, 0.34, sign * 0.934, Math.PI / 2))]);
    }
  });
  const parts = carParts();
  batch(parts.body.clone(), box(0xffffff, { metalness: 0.23, roughness: 0.35 }), cars);
  batch(
    parts.dark.clone(),
    box(0x0e1928, { metalness: 0.32, roughness: 0.32 }),
    cars.map(([m]) => [m]),
  );
  batch(new T.CylinderGeometry(0.195, 0.195, 0.029, 12), box(0x94a1b4, { metalness: 0.35 }), rims);
  batch(
    new T.PlaneGeometry(1, 1),
    flat(0x00060c, { map: glow, transparent: true, depthWrite: false, opacity: 0.95 }),
    shadows,
  );
  batch(new T.BoxGeometry(), flat(0xffffff), lights);
  batch(new T.BoxGeometry(), box(0x182837), grilles);
  batch(new T.BoxGeometry(), flat(0xa7b5c2), marks);
  batch(new T.BoxGeometry(), flat(0x48ffcb), highlight);
  for (const ring of buildings) {
    const geo = extrude({ outer: ring.map(([x, y]) => ({ x, y })) }, 7.2, 1);
    if (!geo) continue;
    blocks.push(add(geo, [box(0x495b70), box(0x495770)]));
    for (let j = 0; j < ring.length; j++) {
      const [x, z] = ring[j],
        [a, b] = ring[(j + 1) % ring.length],
        len = Math.hypot(a - x, b - z);
      for (let n = 1; n < len - 1; n += 3) {
        for (let floor = 0; floor < 2; floor++)
          panels.push([
            pos(
              x + ((a - x) * n) / len,
              1.95 + floor * 3.25,
              z + ((b - z) * n) / len,
              0,
              -Math.atan2(b - z, a - x),
              0,
              1.88,
              1.6,
              0.12,
            ),
            Math.round(n + j + floor) % 4 ? 0x263850 : 0xffce89,
          ]);
      }
    }
  }
  const windows = batch(new T.BoxGeometry(), flat(0xffffff), panels);
  // Only the practice scene adds representative landscape and parking lamps.
  if (simulated) {
    const trunks = [],
      leaves = [],
      posts = [],
      bulbs = [];
    const perimeter = (x, z, i) => {
      const h = 3 + Math.abs(Math.sin(i * 7.2)) * 2.4;
      trunks.push([pos(x, 1.5, z)]);
      leaves.push([pos(x, h, z, 0, i, 0, h * 0.58, h * 0.83, h * 0.59), [0x23504a, 0x375a4e, 0x28455a][i % 3]]);
      if (i % 3 === 1) {
        posts.push([pos(x + 2.6, 3.6, z + 2)]);
        bulbs.push([pos(x + 2.6, 7.2, z + 2)]);
        const blob = new T.Sprite(
          new T.SpriteMaterial({
            map: glow,
            color: 0xffda9c,
            blending: T.AdditiveBlending,
            transparent: true,
            depthWrite: false,
          }),
        );
        blob.position.set(x + 2.6, 7.1, z + 2);
        blob.scale.set(5, 5, 1);
        scene.add(blob);
      }
    };
    for (let i = 0, x = x0 - 14; x < x1 + 20; i++, x += 5.8) {
      perimeter(x, z0 - 15, i);
      perimeter(x, z1 + 15, i + 10);
    }
    for (let i = 0, z = z0 - 9; z < z1 + 10; i++, z += 6) {
      perimeter(x0 - 14, z, i);
      perimeter(x1 + 14, z, i + 10);
    }
    batch(new T.CylinderGeometry(0.16, 0.24, 3, 8), box(0x352f3f), trunks);
    batch(new T.DodecahedronGeometry(1, 1), box(0xffffff, { flatShading: true }), leaves);
    batch(new T.CylinderGeometry(0.07, 0.115, 7.2, 8), box(0x384554), posts);
    batch(new T.BoxGeometry(0.92, 0.135, 0.5), flat(0xfff4dc), bulbs);
  }
  const ring = add(
    new T.RingGeometry(2.67, 2.81, 80),
    flat(0x4ffdc5, { side: T.DoubleSide, transparent: true, opacity: 0.92 }),
    0,
    0.09,
    0,
  );
  ring.rotation.x = -Math.PI / 2;
  const spot = add(
    new T.PlaneGeometry(9, 9),
    flat(0x13ffaf, { map: glow, transparent: true, opacity: 0.62, depthWrite: false }),
    0,
    0.075,
    0,
  );
  spot.rotation.x = -Math.PI / 2;
  const column = add(new T.CylinderGeometry(0.055, 0.055, 3, 10), flat(0x5bffcb), 0, 3, 0);
  const tip = add(new T.ConeGeometry(0.32, 0.64, 12), flat(0x52fbc7), 0, 1.98, 0);
  tip.rotation.x = Math.PI;
  const route = [];
  for (let i = 1; i < path.length; i++) {
    const a = v(path[i - 1], 0.08),
      b = v(path[i], 0.08),
      n = Math.ceil(a.distanceTo(b) / 0.6);
    for (let j = 0; j < n; j++) {
      const p = a.clone().lerp(b, j / n);
      if (p.length() > 2.35) route.push([pos(p.x, p.y, p.z)]);
    }
  }
  const steps = new T.CylinderGeometry(0.123, 0.123, 0.022, 18);
  batch(steps, flat(0x86dbff), route);
  const pulse = add(steps, flat(0xffffff));
  pulse.scale.setScalar(1.35);
  const origin = road && Math.hypot(...road) > 4 ? road : [0, 12];
  const d = Math.hypot(...origin);
  const start = car.practiceStart?.position ?? {
    x: (origin[0] * Math.max(5, d - 0.65)) / d,
    y: (origin[1] * Math.max(5, d - 0.65)) / d,
  };
  let rot = car.practiceStart?.heading ?? bearingToCar(start),
    pitch = -6,
    raf,
    previous = 0,
    width = 0,
    height = 0,
    lastNotice = "",
    drag = null;
  const update = ({ mode, pose, position, recenter, full, reverse }) => {
    const pos = position || start;
    if (recenter !== update.reset) {
      rot = recenter === 0 && car.practiceStart ? car.practiceStart.heading : bearingToCar(pos);
      pitch = -6;
      update.reset = recenter;
    }
    update.data = { mode, pose, pos, full, reverse };
  };
  const down = (e) => {
    if (update.data?.mode === "eye" && !update.data.pose) {
      drag = [e.clientX, e.clientY, rot, pitch];
      el.setPointerCapture?.(e.pointerId);
    }
  };
  const move = (e) => {
    if (drag) {
      rot = drag[2] + (drag[0] - e.clientX) * 0.25;
      pitch = clamp(drag[3] + (e.clientY - drag[1]) * 0.17, -48, 45);
    }
  };
  const up = () => {
    drag = null;
  };
  el.addEventListener("pointerdown", down);
  el.addEventListener("pointermove", move);
  el.addEventListener("pointerup", up);
  el.addEventListener("pointercancel", up);
  let direction = rot,
    elevation = pitch;
  const draw = (t) => {
    raf = requestAnimationFrame(draw);
    if (t - previous < 30 || !update.data || document.hidden) return;
    const dt = Math.min(1, (t - previous) / 110);
    previous = t;
    const w = el.clientWidth,
      h = el.clientHeight;
    if (!w || !h) return;
    if (w !== width || h !== height) {
      renderer.setSize(w, h, false);
      width = w;
      height = h;
      camera.aspect = w / h;
    }
    const { mode, pose, pos: viewer, full } = update.data;
    const overview = mode === "overview",
      aim = bearingToCar(viewer);
    for (const block of blocks) block.scale.y = overview ? 0.022 : 1;
    windows.visible = !overview;
    // Keep the whole lot legible even when the camera is hundreds of metres above it.
    scene.fog.density = overview ? 0 : 0.0042;
    direction += angle((pose?.heading ?? rot) - direction) * (motion ? dt : 1);
    elevation += ((pose?.pitch ?? pitch) - elevation) * (motion ? dt : 1);
    const walkLength = Math.hypot(...origin);
    const fov = overview ? 55 : clamp(68 / Math.sqrt(camera.aspect), 55, 82);
    camera.fov = fov;
    if (overview) {
      const cx = full ? (x0 + x1) / 2 : origin[0] / 2,
        cz = full ? (z0 + z1) / 2 : origin[1] / 2;
      // Fit the longer side of the lot along the longer screen dimension.
      const dx = x1 - x0,
        dz = z1 - z0;
      const rotate = dx > dz !== camera.aspect > 1;
      const size = full
        ? Math.max(20, ((rotate ? dz : dx) / camera.aspect) * 1.22, (rotate ? dx : dz) * 1.56)
        : Math.max(21, walkLength * 1.87);
      const a = full ? (rotate ? Math.PI / 2 : 0) : Math.atan2(origin[0], origin[1]) - 0.25;
      const tilt = full ? 0.23 : 0.54;
      camera.position.set(
        cx + Math.sin(a) * size * tilt,
        size * (full ? 0.96 : 0.82),
        cz + Math.cos(a) * size * tilt,
      );
      camera.lookAt(cx, 0, cz);
    } else {
      const yaw = direction * radians,
        tilt = elevation * radians;
      camera.position.set(viewer.x, 1.7, viewer.y);
      camera.rotation.order = "YXZ";
      camera.rotation.set(tilt, -yaw, 0);
    }
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld();
    sky.position.copy(camera.position);
    const distance = Math.hypot(viewer.x, viewer.y);
    const beaconHeight = overview ? 2.2 : clamp(distance * 0.23 + 1.55, 2.6, 36);
    column.scale.y = (beaconHeight - 1.9) / 3;
    column.position.y = (beaconHeight + 1.9) / 2;
    ring.scale.setScalar(motion ? 1 + 0.05 * Math.sin(t / 400) : 1);
    pulse.visible = !!route.length && motion;
    if (pulse.visible) {
      const i = Math.floor(t / 165) % route.length;
      pulse.position.setFromMatrixPosition(route[update.data.reverse ? route.length - 1 - i : i][0]);
      pulse.position.y += 0.018;
    }
    const p = new T.Vector3(0, beaconHeight, 0).project(camera);
    const pinVisible = p.z < 1 && p.z > -1 && Math.abs(p.x) < 0.96 && Math.abs(p.y) < 0.91;
    const dx = angle(aim - direction);
    const notice = pinVisible
      ? ""
      : Math.abs(dx) > 145
        ? "Turn around"
        : Math.abs(dx) > 18
          ? dx > 0
            ? "Turn right"
            : "Turn left"
          : p.y > 0
            ? "Look up"
            : "Look down";
    const xPin = ((p.x + 1) * w) / 2;
    const labelX = clamp(xPin, 65, w - 65),
      labelY = clamp(((1 - p.y) * h) / 2, 94, h - 65);
    hud.pin.style.setProperty("--tip", clamp(xPin - labelX, -30, 30) + "px");
    hud.pin.style.visibility = pinVisible ? "visible" : "hidden";
    hud.pin.style.transform = "translate3d(" + labelX + "px," + labelY + "px,0) translate(-50%,-100%)";
    if (lastNotice !== notice) {
      hud.turn.textContent = notice;
      lastNotice = notice;
    }
    hud.turn.hidden = pinVisible;
    hud.door.hidden = !overview || full || !road;
    if (!hud.door.hidden) {
      const q = v(road, 0.19).project(camera);
      const x = clamp(((q.x + 1) * w) / 2, 75, w - 75),
        y = clamp(((1 - q.y) * h) / 2 + 14, 85, h - 130);
      hud.door.style.transform = "translate3d(" + x + "px," + y + "px,0) translateX(-50%)";
    }
    renderer.render(scene, camera);
  };
  raf = requestAnimationFrame(draw);
  return {
    update,
    dispose() {
      cancelAnimationFrame(raf);
      el.removeEventListener("pointerdown", down);
      el.removeEventListener("pointermove", move);
      el.removeEventListener("pointerup", up);
      el.removeEventListener("pointercancel", up);
      scene.traverse((o) => {
        if (o.isInstancedMesh) o.dispose();
        o.geometry?.dispose();
        if (o.material) for (const m of [].concat(o.material)) m.dispose();
      });
      asphalt.dispose();
      glow.dispose();
      renderer.dispose();
    },
  };
}
