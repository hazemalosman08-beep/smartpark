import { cameraLotToSiteLot } from "../vision/siteLink.js";

// Paired pilot only. The public occupancy endpoint carries an opaque packet.
// The random session key is shared in person and kept in memory on both ends.
const encoder = new TextEncoder();
const b64 = (bytes) =>
  btoa(String.fromCharCode(...bytes))
    .replaceAll("+", "-")
    .replaceAll("/", "_")
    .replaceAll("=", "");
const decode = (s) => Uint8Array.from(atob(s.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));
const nonce = (n) => crypto.getRandomValues(new Uint8Array(n));
const importKey = (code) => crypto.subtle.importKey("raw", decode(code), "AES-GCM", false, ["encrypt", "decrypt"]);
const params = (id, at, iv) => ({ name: "AES-GCM", iv, additionalData: encoder.encode(JSON.stringify([id, at])) });

export function startAssist(id, now = Date.now()) {
  return { id, code: b64(nonce(16)), expires: now + 900000, keys: new Map() };
}

export async function sealCars(session, feed, tracks, cameraLot, siteLot) {
  const at = feed.reading.at;
  if (session.id !== feed.id || session.expires <= at || feed.reading.online === false) return null;
  const cars = [],
    keys = new Map();
  for (const t of tracks) {
    if (t.state !== "confirmed" || !t.ground || !t.vehicle_id || t.missed) continue;
    // Avoid broadcasting the rows of already parked cars.
    const old = session.keys.get(t.vehicle_id);
    if (t.motion !== "moving" && (!old || at - old.moved > 35000)) continue;
    const point = feed.camera ? cameraLotToSiteLot(cameraLot, siteLot, feed.camera.link, t.ground) : t.ground;
    if (!Number.isFinite(point?.x) || !Number.isFinite(point?.y)) continue;
    const key = old?.key || b64(nonce(8));
    keys.set(t.vehicle_id, { key, moved: t.motion === "moving" ? at : old.moved });
    cars.push({ key, point: { x: +point.x.toFixed(3), y: +point.y.toFixed(3) }, parked: t.motion === "parked" });
    if (cars.length >= 80) break;
  }
  session.keys = keys;
  const iv = nonce(12);
  const payload = encoder.encode(JSON.stringify({ expires: session.expires, cars }));
  const ciphertext = await crypto.subtle.encrypt(params(feed.id, at, iv), await importKey(session.code), payload);
  return b64(iv) + b64(new Uint8Array(ciphertext));
}

export async function openCars(code, id, reading, now = Date.now()) {
  if (
    !reading?.assist ||
    reading.online === false ||
    reading.at < now - 4500 ||
    reading.at > now + 500 ||
    !/^[A-Za-z0-9_-]{22}$/.test(code) ||
    reading.assist.length > 16000
  )
    return null;
  try {
    const data = await crypto.subtle.decrypt(
      params(id, reading.at, decode(reading.assist.slice(0, 16))),
      await importKey(code),
      decode(reading.assist.slice(16)),
    );
    const frame = JSON.parse(new TextDecoder().decode(data));
    return frame.expires > now && Array.isArray(frame.cars) ? frame.cars : null;
  } catch {
    return null;
  }
}
