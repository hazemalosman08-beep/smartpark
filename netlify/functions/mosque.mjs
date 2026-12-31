// Pilot only. Keep sections independent from camera readings and driver IDs.
import { getStore } from "@netlify/blobs";
import { staffFromRequest, sha256 } from "../shared/staffAuth.mjs";

const areas = ["front", "east"];
const statuses = ["available", "filling", "full"];
const minute = 60_000;
export const STAFF_TTL = 15 * minute,
  VISIT_TTL = 3 * 60 * minute,
  EXIT_TTL = 5 * minute;
const historyWindow = 29 * 86400000;
const response = (data, status = 200) =>
  Response.json(data, { status, headers: { "cache-control": "private, no-store" } });
const invalid = () => response({ error: "Check the section and report." }, 400);

const localClock = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/Detroit",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  weekday: "short",
  hour: "2-digit",
  minute: "2-digit",
  hourCycle: "h23",
});
function localTime(time) {
  const p = Object.fromEntries(localClock.formatToParts(time).map(({ type, value }) => [type, value]));
  return {
    date: [p.year, p.month, p.day].join("-"),
    day: p.weekday,
    minutes: 60 * Number(p.hour) + Number(p.minute),
  };
}

// Same weekday AND local time, one vote per previous date. No inference from
// the number of people participating. Require at least three observed dates.
export function usualStatus(rows, now) {
  const t = localTime(now),
    votes = new Map();
  for (const row of rows) {
    if (row.at > now || now - row.at > historyWindow || !statuses.includes(row.status)) continue;
    const when = localTime(row.at);
    if (when.day !== t.day || when.date === t.date || Math.abs(when.minutes - t.minutes) > 15) continue;
    const prev = votes.get(when.date);
    const delta = Math.abs(when.minutes - t.minutes);
    if (!prev || delta <= prev.delta) votes.set(when.date, { delta, value: row.status });
  }
  if (votes.size < 3) return null;
  const status = statuses.find((s) => [...votes.values()].filter((v) => v.value === s).length > votes.size / 2);
  return status ? { status, days: votes.size } : null;
}

async function history(store, area, now) {
  const rows = (await store.get("staff/" + area, { type: "json" })) || [];
  return rows.filter((r) => r.at <= now && now - r.at <= historyWindow);
}

// Each voluntary report has its own key. Only totals and short-lived activity
// signals are returned. Expiry, clearing a pin and losing GPS never imply an exit.
async function snapshot(store, now) {
  const [lists, { blobs }] = await Promise.all([
    Promise.all(areas.map((a) => history(store, a, now))),
    store.list({ prefix: "events/" }),
  ]);
  const sections = {};
  areas.forEach((area, i) => {
    const rows = lists[i],
      last = rows.at(-1);
    const report =
      last?.status && now - last.at < STAFF_TTL
        ? { status: last.status, at: last.at, until: last.at + STAFF_TTL }
        : null;
    sections[area] = { report, usual: usualStatus(rows, now), parked: 0, arrivals: 0, leftUntil: 0 };
  });
  const stale = [],
    seen = new Set();
  for (const { key } of blobs) {
    const [, hash, area, event, ts] = key.split("/");
    const at = Number(ts),
      age = now - at;
    if (hash === "rate") {
      if (Number(area) < Math.floor(now / (10 * minute))) stale.push(key);
      continue;
    }
    if (!areas.includes(area) || !Number.isFinite(age) || age < 0) continue;
    const s = sections[area];
    if (age >= (event === "out" ? EXIT_TTL : VISIT_TTL)) stale.push(key);
    else if (event === "out") s.leftUntil = Math.max(s.leftUntil, at + EXIT_TTL);
    else if (!seen.has(hash)) {
      seen.add(hash);
      s.parked++;
      if (age < 10 * minute) s.arrivals++;
    }
  }
  // Limit cleanup per request. A failed cleanup never makes old reports current.
  await Promise.allSettled(stale.slice(0, 40).map((key) => store.delete(key)));
  return response({ now, sections });
}

async function updateVisit(req, store, body, now) {
  if (typeof body.visit !== "string" || !/^[a-f0-9]{48}$/.test(body.visit)) return invalid();
  const prefix = "events/" + (await sha256(body.visit)).slice(0, 32) + "/";
  const { blobs } = await store.list({ prefix });
  if (req.method === "DELETE") {
    for (const { key } of blobs) {
      const [, , area, event, ts] = key.split("/");
      if (event !== "in") continue;
      if (now - Number(ts) < VISIT_TTL && body.departed === true)
        await store.setJSON(prefix + area + "/out/" + now, {});
      await store.delete(key);
    }
    return response({ ok: true });
  }
  if (!areas.includes(body.area)) return invalid();
  if (blobs.length) {
    const [, , area, event, ts] = blobs[0].key.split("/");
    if (event === "in" && area === body.area && Number(ts) + VISIT_TTL > now)
      return response({ ok: true, until: Number(ts) + VISIT_TTL });
    return response({ error: "This report has already ended." }, 409);
  }
  // Shared Wi-Fi is common. Cap bursts without collecting raw addresses.
  const addr = req.headers.get("x-nf-client-connection-ip");
  if (addr) {
    const bucket = Math.floor(now / (10 * minute));
    const key = "events/rate/" + bucket + "/" + (await sha256(bucket + ":" + addr)).slice(0, 24);
    const prev = await store.get(key, { type: "json" });
    const n = prev?.bucket === bucket ? prev.n : 0;
    if (n >= 60) return response({ error: "Too many reports. Try again later." }, 429);
    await store.setJSON(key, { bucket, n: n + 1 });
  }
  await store.setJSON(prefix + body.area + "/in/" + now, {});
  return response({ ok: true, until: now + VISIT_TTL });
}

export async function handle(req, store, auth, now = Date.now()) {
  try {
    if (req.method === "GET") return await snapshot(store, now);
    if (!["POST", "DELETE", "PUT"].includes(req.method)) return response({ error: "Unsupported request." }, 405);
    if (!req.headers.get("content-type")?.startsWith("application/json")) return invalid();
    const raw = await req.text();
    if (raw.length > 512) return response({ error: "Request too large." }, 413);
    let body;
    try {
      body = JSON.parse(raw);
    } catch {
      return invalid();
    }
    if (!body || typeof body !== "object") return invalid();
    if (req.method !== "PUT") return await updateVisit(req, store, body, now);
    const user = await staffFromRequest(req, auth, now);
    if (!["owner", "staff"].includes(user?.role)) return response({ error: "Sign in as staff again." }, 401);
    const { area, status } = body;
    if (!areas.includes(area) || !(status === null || statuses.includes(status))) return invalid();
    const rows = await history(store, area, now);
    // Clear also retracts the most recent mistaken observation from history.
    if (status === null) rows.pop();
    rows.push({ at: now, status });
    await store.setJSON("staff/" + area, rows.slice(-2000));
    return response({ ok: true });
  } catch {
    return response({ error: "Parking updates unavailable. Please retry." }, 503);
  }
}
export default (req) =>
  handle(
    req,
    getStore({ name: "mosque-pilot", consistency: "strong" }),
    getStore({ name: "staff", consistency: "strong" }),
  );
