// The parking layout module (./parkingLayout, used as delivered) in
// SmartPark's own terms: its rows of spaces in image pixels become the app's
// spaces in % of the picture, and its search runs in a module worker so the
// page doesn't freeze on a big photo.
//
// What it adds: a second, independent painted-line finder (stripe spacing by
// autocorrelation, both-sided strokes, single or paired rows). Spaces it had
// to infer across one missing divider are marked `inferred` for staff to check.
// It reads geometry only: every space starts with its occupancy unknown.
import { detectPixels } from "./parkingLayout/lot.mjs";

/**
 * Find the rows in a picture (ImageData-like { width, height, data }).
 * mask: the lot's outline in % of the picture (or null). Resolves to the
 * module's lot ({ rows, count, ... }); in a worker when the browser has one.
 */
export function detectLayout(pixels, mask = null, options = {}, { timeoutMs = 20000 } = {}) {
  const region = mask?.length >= 3 ? mask.map((p) => [(p.x / 100) * pixels.width, (p.y / 100) * pixels.height]) : undefined;
  const opts = { ...(region ? { region } : {}), ...options };
  if (typeof Worker !== "function" || typeof window === "undefined") return Promise.resolve(detectPixels(pixels, opts));
  return new Promise((resolve, reject) => {
    let worker;
    try {
      worker = new Worker(new URL("./parkingLayout/worker.mjs", import.meta.url), { type: "module" });
    } catch {
      try { resolve(detectPixels(pixels, opts)); } catch (e) { reject(e); }
      return;
    }
    const id = `lot-${Date.now().toString(36)}`;
    const done = (fn) => { clearTimeout(timer); worker.terminate(); fn(); };
    const timer = setTimeout(() => done(() => reject(new Error("The layout search took too long"))), timeoutMs);
    worker.onmessage = ({ data }) => {
      if (data?.id !== id) return; // a stale answer
      done(() => (data.error ? reject(new Error(data.error)) : resolve(data.lot)));
    };
    worker.onerror = (e) => done(() => reject(new Error(e?.message || "The layout worker failed")));
    const copy = { width: pixels.width, height: pixels.height, data: new Uint8ClampedArray(pixels.data) };
    worker.postMessage({ id, image: copy, options: opts }, [copy.data.buffer]);
  });
}

const letter = (i) => (i < 26 ? String.fromCharCode(65 + i) : `${String.fromCharCode(64 + Math.floor(i / 26))}${String.fromCharCode(65 + (i % 26))}`);

/**
 * The module's lot -> SmartPark spaces ({ id, label, row, index, poly, auto,
 * inferred, support }) in % of a picture of lot.width x lot.height. Each
 * space's first edge (poly[0]-poly[1]) faces away from the row it is paired
 * with, i.e. towards the drive lane, as the app expects.
 * usedRows: row letters already taken (new rows get the next free ones).
 */
export function layoutToStalls(lot, usedRows = []) {
  if (!lot?.rows?.length) return [];
  const W = lot.width, H = lot.height;
  const pct = ([x, y]) => ({ x: Math.round((x / W) * 10000) / 100, y: Math.round((y / H) * 10000) / 100 });
  const mid = (row) => {
    const n = row.spaces.length;
    return { x: row.spaces.reduce((t, s) => t + s.center[0], 0) / n, y: row.spaces.reduce((t, s) => t + s.center[1], 0) / n };
  };
  const used = new Set(usedRows);
  let next = 0;
  const out = [];
  lot.rows.forEach((row) => {
    if (!row.spaces.length) return;
    const s0 = row.spaces[0];
    // Across the row: from the poly's first edge towards its back edge.
    const a = (s0.angle * Math.PI) / 180, nx = -Math.sin(a), ny = Math.cos(a);
    const m = mid(row);
    // The paired row (back to back): the nearest row centre within 1.6 depths, across the row.
    let pairSide = 0, best = Infinity;
    for (const other of lot.rows) {
      if (other === row || !other.spaces.length) continue;
      const o = mid(other), dx = o.x - m.x, dy = o.y - m.y;
      const across = dx * nx + dy * ny, along = Math.abs(dx * Math.cos(a) + dy * Math.sin(a));
      const span = (row.spaces.length * s0.width) / 2 + (other.spaces.length * other.spaces[0].width) / 2;
      if (Math.abs(across) < s0.depth * 1.6 && along < span && Math.abs(across) < best) { best = Math.abs(across); pairSide = Math.sign(across); }
    }
    // The module's polygon: [back-left?] corners at -depth/2 first. If the paired row
    // lies on that side, the first edge is the back: turn the space round.
    const flip = pairSide < 0;
    while (used.has(letter(next))) next += 1;
    const name = letter(next);
    used.add(name);
    row.spaces.forEach((s, i) => {
      const p = s.polygon;
      const poly = (flip ? [p[2], p[3], p[0], p[1]] : p).map(pct);
      out.push({
        id: `${name}${i + 1}-p${Math.random().toString(36).slice(2, 7)}`, label: `${name}${i + 1}`, row: name, index: i + 1,
        poly, auto: true, ...(s.source === "inferred" ? { inferred: true } : {}), ...(Number.isFinite(s.support) ? { support: s.support } : {}),
      });
    });
  });
  return out;
}

// Centre and row direction of a space in % (aspect: picture width / height).
const centre = (s) => ({ x: s.poly.reduce((t, q) => t + q.x, 0) / 4, y: s.poly.reduce((t, q) => t + q.y, 0) / 4 });
const dirOf = (s, aspect) => Math.atan2(s.poly[1].y - s.poly[0].y, (s.poly[1].x - s.poly[0].x) * aspect);
const inside = (p, poly) => {
  let c = false;
  for (let i = 0, j = poly.length - 1; i < poly.length; j = i, i += 1) {
    const a = poly[i], b = poly[j];
    if ((a.y > p.y) !== (b.y > p.y) && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) c = !c;
  }
  return c;
};

/**
 * Two sets of spaces for the same picture -> one: the fuller set as it is,
 * plus the other set's spaces that fill gaps in it (not overlapping any space
 * kept, and turned the same way as the kept spaces, within 10 degrees).
 * aspect: picture width / height. Returns { stalls, base: "a" | "b", added }.
 */
export function combineSpaces(a, b, aspect = 1, { minRun = 4 } = {}) {
  const [base, other, which] = b.length >= a.length * 0.9 && b.length > 0 ? [b, a, "b"] : [a, b, "a"];
  if (!base.length) return { stalls: other, base: which === "a" ? "b" : "a", added: 0 };
  const dirs = base.map((s) => dirOf(s, aspect));
  // The kept spaces' main direction (doubled angles: a line has no direction).
  const main = Math.atan2(dirs.reduce((t, d) => t + Math.sin(2 * d), 0), dirs.reduce((t, d) => t + Math.cos(2 * d), 0)) / 2;
  // The other set's spaces that fit in the gaps, row by row. A row adds only
  // when at least `minRun` of its spaces fit: odd bits of 2 or 3 (often half
  // on a neighbouring row) would block the rows that really go there.
  const fits = other.filter((s) => {
    let d = Math.abs(dirOf(s, aspect) - main) % Math.PI;
    d = Math.min(d, Math.PI - d);
    if (d > (10 * Math.PI) / 180) return false;
    const c = centre(s);
    return !base.some((k) => inside(c, k.poly) || inside(centre(k), s.poly));
  });
  const byRow = new Map();
  for (const s of fits) { if (!byRow.has(s.row)) byRow.set(s.row, []); byRow.get(s.row).push(s); }
  const kept = [...base];
  const taken = new Set(base.map((s) => s.row));
  let next = 0;
  for (const list of byRow.values()) {
    if (list.length < minRun) continue;
    while (taken.has(letter(next))) next += 1;
    const row = letter(next);
    taken.add(row);
    for (const s of list) kept.push({ ...s, row, label: `${row}${s.index}`, id: `${row}${s.index}-c${Math.random().toString(36).slice(2, 7)}` });
  }
  return { stalls: kept, base: which, added: kept.length - base.length };
}
