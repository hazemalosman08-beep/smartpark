// Video frames of the hybrid simulation (HybridSim.jsx ?video=1): the lot on
// the left, live counts and a running explanation of events on the right.
// Car positions are interpolated between two simulated seconds (f in 0..1).

export const BIN_COLOR = (b) => (b == null ? "#9ca3af" : b < 12 ? `hsl(${b * 30}, 70%, 48%)` : ["#151515", "#4b5563", "#a3a3a3", "#f5f5f5"][b - 12]);
const STATE_TINT = {
  "verified-available": "#22c55e", "likely-available": "#86efac", "verified-occupied": "#ef4444",
  "likely-occupied": "#fca5a5", assigned: "#f59e0b", unknown: "#525252",
};

/** What happened, in words, for the caption list (null: not worth a caption). */
export function caption(e) {
  switch (e.type) {
    case "entry": return e.tag ? { text: `Car enters: entrance camera gives it temporary tag ${e.tag} (colour, size, shape; no plate)`, tag: e.tag, color: "#facc15" } : null;
    case "handoff": return { text: `${e.tag} handed over from camera ${e.from} to ${e.to}`, tag: e.tag, color: "#fb923c" };
    case "tracked-park": return { text: `${e.tag} followed into space ${e.spaceId} and confirmed; camera released`, space: e.spaceId, color: "#22c55e" };
    case "track-lost": return { text: `${e.tag} lost (${{ occluded: "hidden behind other cars", "competing-tasks": "camera needed elsewhere", "no-camera": "no camera free", "camera-move": "camera re-aiming", "out-of-view": "out of view", "handoff": "handoff failed" }[e.why] || e.why}): queued, likely spaces predicted`, tag: e.tag, color: "#e879f9" };
    case "track-reacquired": return { text: `Lost ${e.tag} found parked in ${e.space} by a later look`, space: e.space, color: "#e879f9" };
    case "track-reacquired-moving": return { text: `Lost ${e.tag} spotted still driving: followed again`, tag: e.tag, color: "#e879f9" };
    case "track-id-recovered": return { text: `Identity swap caught: the car in ${e.space} is ${e.tag}, not ${e.was}`, space: e.space, color: "#38bdf8" };
    case "exit-released": return { text: `Car leaves: matched to its tag with confidence; ${e.spaceId || "its space"} released, tag data deleted`, space: e.spaceId, color: "#60a5fa" };
    case "exit-unmatched": return { text: "Car leaves: no clear match, so no space is released until a camera checks", color: "#94a3b8" };
    case "space-change": return { text: `${e.tag} moved from ${e.from} to ${e.to}`, space: e.to, color: "#38bdf8" };
    case "zone-guidance": return { text: `SmartPark driver: no space sure enough, sent to zone ${e.zone}`, color: "#a78bfa" };
    case "guided": return { text: `SmartPark driver sent to space ${e.space} (${Math.round((e.p || 0) * 100)}% likely still free on arrival)`, space: e.space, color: "#a78bfa" };
    default: return null;
  }
}

export function drawVideo(g, W, H, { lot, prev, cur, f, captions, title, sub, flashes }) {
  g.setTransform(1, 0, 0, 1, 0, 0);
  g.fillStyle = "#0b111b"; g.fillRect(0, 0, W, H);
  const pad = 22;
  const lotW = Math.min(W * 0.48, ((lot.W + 2 * pad) / (lot.H + 2 * pad)) * H);
  const sc = Math.min(lotW / (lot.W + 2 * pad), H / (lot.H + 2 * pad));
  const ox = (lotW - (lot.W + 2 * pad) * sc) / 2 + pad * sc, oy = (H - (lot.H + 2 * pad) * sc) / 2 + pad * sc;
  const X = (x) => ox + x * sc, Y = (y) => oy + y * sc;
  // the lot side is clipped (buildings and camera views stay out of the panel)
  g.save(); g.beginPath(); g.rect(0, 0, lotW, H); g.clip();
  g.fillStyle = "#1f2937"; g.fillRect(X(0), Y(0), lot.W * sc, lot.H * sc);
  for (const d of lot.dests) {
    const horiz = Math.abs(d.y - lot.H / 2) > Math.abs(d.x - lot.W / 2) * (lot.H / lot.W);
    g.fillStyle = "#334155";
    if (horiz) g.fillRect(X(d.x - d.w / 2), Y(d.y - 8), d.w * sc, 16 * sc); else g.fillRect(X(d.x - 8), Y(d.y - d.w / 2), 16 * sc, d.w * sc);
  }
  const now = cur.t - 1 + f;
  const flashOn = (pred) => flashes.some((x) => x.until > now && pred(x));
  // spaces: the engine's belief as the outline, the real car (its colour) inside
  lot.spaces.forEach((s, i) => {
    const v = cur.spaces[i];
    const w = 2.5 * sc, h = 5.2 * sc;
    g.fillStyle = "#273244"; g.fillRect(X(s.x) - w / 2, Y(s.y) - h / 2, w, h);
    g.strokeStyle = STATE_TINT[v.state] || "#525252"; g.lineWidth = Math.max(1, sc * 0.35);
    g.strokeRect(X(s.x) - w / 2, Y(s.y) - h / 2, w, h);
    if (v.occ) { g.fillStyle = BIN_COLOR(v.bin); g.fillRect(X(s.x) - w * 0.33, Y(s.y) - h * 0.38, w * 0.66, h * 0.76); }
    if (flashOn((x) => x.space === s.id)) { g.strokeStyle = "#ffffff"; g.lineWidth = 2; g.strokeRect(X(s.x) - w / 2 - 2, Y(s.y) - h / 2 - 2, w + 4, h + 4); }
  });
  // lost cars: their likely spaces
  for (const tk of cur.tracks || []) if (tk.likely) for (const i of tk.likely) { const s = lot.spaces[i]; g.strokeStyle = "rgba(232,121,249,0.9)"; g.lineWidth = 1.5; g.beginPath(); g.arc(X(s.x), Y(s.y), 2.4 * sc, 0, 7); g.stroke(); }
  // PTZ cameras and what each is looking at
  for (const c of cur.cams) {
    if (c.plan && !c.failed) {
      const a = (c.plan.pan * Math.PI) / 180, hf = (c.plan.hf * Math.PI) / 360, r = Math.max(lot.W, lot.H) * 0.55 * sc;
      g.fillStyle = "rgba(56,189,248,0.08)"; g.beginPath(); g.moveTo(X(c.x), Y(c.y)); g.arc(X(c.x), Y(c.y), r, a - hf, a + hf); g.closePath(); g.fill();
    }
  }
  // cars driving: interpolated, in their own colour, with their tag
  const before = new Map((prev?.moving || []).map((m) => [m.id, m]));
  const cars = cur.moving.map((m) => {
    const p = before.get(m.id);
    const x = p ? p.x + (m.x - p.x) * f : m.x, y = p ? p.y + (m.y - p.y) * f : m.y;
    const ang = p && Math.hypot(m.x - p.x, m.y - p.y) > 0.05 ? Math.atan2(m.y - p.y, m.x - p.x) : 0;
    return { ...m, x, y, ang };
  });
  const byTag = new Map(cars.filter((c) => c.tag).map((c) => [c.tag, c]));
  // which camera follows which car
  for (const tk of cur.tracks || []) {
    if (!tk.cam) continue;
    const c = cur.cams.find((k) => k.id === tk.cam), car = byTag.get(tk.tag);
    if (!c || !car) continue;
    g.strokeStyle = "rgba(251,146,60,0.95)"; g.lineWidth = 2; g.setLineDash([6, 4]);
    g.beginPath(); g.moveTo(X(c.x), Y(c.y)); g.lineTo(X(car.x), Y(car.y)); g.stroke(); g.setLineDash([]);
  }
  for (const car of cars) {
    g.save(); g.translate(X(car.x), Y(car.y)); g.rotate(car.ang);
    g.fillStyle = BIN_COLOR(car.bin); g.strokeStyle = car.leaving ? "#fb923c" : car.isApp ? "#a78bfa" : "#0b111b"; g.lineWidth = car.isApp || car.leaving ? 2 : 1;
    g.fillRect(-2.3 * sc, -1 * sc, 4.6 * sc, 2 * sc); g.strokeRect(-2.3 * sc, -1 * sc, 4.6 * sc, 2 * sc);
    g.restore();
    if (flashOn((x) => x.tag === car.tag)) { g.strokeStyle = "#ffffff"; g.lineWidth = 2; g.beginPath(); g.arc(X(car.x), Y(car.y), 4 * sc, 0, 7); g.stroke(); }
    if (car.tag) { g.font = "600 10px system-ui, sans-serif"; g.lineWidth = 3; g.strokeStyle = "#0b111b"; g.strokeText(car.tag, X(car.x) + 3 * sc, Y(car.y) - 2 * sc); g.fillStyle = "#e2e8f0"; g.fillText(car.tag, X(car.x) + 3 * sc, Y(car.y) - 2 * sc); }
  }
  for (const tk of cur.tracks || []) if (tk.state === "lost") { g.fillStyle = "#e879f9"; g.beginPath(); g.moveTo(X(tk.x), Y(tk.y) - 7); g.lineTo(X(tk.x) + 6, Y(tk.y) + 5); g.lineTo(X(tk.x) - 6, Y(tk.y) + 5); g.closePath(); g.fill(); }
  for (const c of cur.cams) {
    g.fillStyle = c.failed ? "#6b7280" : "#38bdf8"; g.beginPath(); g.arc(X(c.x), Y(c.y), 6, 0, 7); g.fill();
    g.font = "600 10px system-ui, sans-serif"; g.fillStyle = "#bae6fd"; g.fillText(c.id, X(c.x) + 8, Y(c.y) + 4);
  }
  for (const gt of lot.gates) { g.fillStyle = "#facc15"; g.fillRect(X(gt.x) - 5 * sc, Y(gt.y) - 2 * sc, 10 * sc, 4 * sc); g.font = "600 11px system-ui, sans-serif"; g.fillStyle = "#fde68a"; g.fillText("Entrance/exit camera", X(gt.x) + 6 * sc, Y(gt.y) + 4); }

  g.restore();
  // ---- the panel ----
  const px = lotW + 28, pw = W - px - 24;
  g.fillStyle = "#e5e7eb"; g.font = "700 22px system-ui, sans-serif"; g.fillText(title, px, 40);
  g.fillStyle = "#f0abfc"; g.font = "600 13px system-ui, sans-serif"; g.fillText("SIMULATION: modelled cars and cameras, not a real lot", px, 62);
  g.fillStyle = "#94a3b8"; g.font = "13px system-ui, sans-serif"; g.fillText(sub, px, 82);
  const tr = cur.tracks || [], cnt = (s) => tr.filter((t) => t.state === s).length;
  const R = cur.results, o = R.occupancy, T = R.tracking;
  const hh = Math.floor(now / 3600), mm = Math.floor((now % 3600) / 60), ss = Math.floor(now % 60);
  const tiles = [
    ["Clock", `${String(hh).padStart(2, "0")}:${String(mm).padStart(2, "0")}:${String(ss).padStart(2, "0")}`],
    ["Cars in the lot", String(cur.spaces.filter((x) => x.occ).length + cur.moving.length)],
    ["Being followed", String(cnt("tracking") + cnt("confirming"))],
    ["Waiting for a camera", String(cnt("pending"))],
    ["Lost, searching", String(cnt("lost"))],
    ["Occupancy accuracy", o.accuracy ? `${(o.accuracy * 100).toFixed(1)}%` : "–"],
    ["Followed in & confirmed", T?.completion != null ? `${(T.completion * 100).toFixed(0)}%` : "–"],
    ["Confirmations correct", T?.confirmCorrect != null ? `${(T.confirmCorrect * 100).toFixed(0)}%` : "–"],
  ];
  const tw = (pw - 3 * 10) / 4;
  tiles.forEach(([k, v], i) => {
    const x = px + (i % 4) * (tw + 10), y = 100 + Math.floor(i / 4) * 66;
    g.fillStyle = "#151d2b"; g.fillRect(x, y, tw, 56);
    g.fillStyle = "#94a3b8"; g.font = "12px system-ui, sans-serif"; g.fillText(k, x + 10, y + 20);
    g.fillStyle = "#f8fafc"; g.font = "700 20px system-ui, sans-serif"; g.fillText(v, x + 10, y + 45);
  });
  // legend
  const leg = [["#fb923c", "camera following a car (dashed)"], ["#e879f9", "lost car ▲ and its likely spaces ○"], ["#22c55e", "space outline: engine says free"], ["#ef4444", "space outline: engine says taken"], ["#a78bfa", "SmartPark driver (purple edge)"], ["#38bdf8", "PTZ camera and its view"]];
  leg.forEach(([c, t], i) => {
    const x = px + (i % 2) * (pw / 2), y = 252 + Math.floor(i / 2) * 20;
    g.fillStyle = c; g.fillRect(x, y - 9, 12, 10);
    g.fillStyle = "#cbd5e1"; g.font = "12px system-ui, sans-serif"; g.fillText(t, x + 18, y);
  });
  // what just happened
  g.fillStyle = "#e5e7eb"; g.font = "700 15px system-ui, sans-serif"; g.fillText("What just happened", px, 334);
  captions.slice(0, 10).forEach((c, i) => {
    const y = 360 + i * 34, age = now - c.at, a = Math.max(0.35, 1 - age / 90);
    g.globalAlpha = a;
    g.fillStyle = c.color; g.fillRect(px, y - 13, 4, 26);
    g.fillStyle = "#64748b"; g.font = "12px system-ui, sans-serif";
    g.fillText(`${String(Math.floor(c.at / 3600)).padStart(2, "0")}:${String(Math.floor((c.at % 3600) / 60)).padStart(2, "0")}:${String(Math.floor(c.at % 60)).padStart(2, "0")}`, px + 12, y + 4);
    g.fillStyle = "#e2e8f0"; g.font = "14px system-ui, sans-serif";
    wrapText(g, c.text, px + 80, y + 4, pw - 84);
    g.globalAlpha = 1;
  });
}

function wrapText(g, text, x, y, max) {
  if (g.measureText(text).width <= max) { g.fillText(text, x, y); return; }
  let t = text;
  while (t.length > 4 && g.measureText(`${t}…`).width > max) t = t.slice(0, -1);
  g.fillText(`${t}…`, x, y);
}
