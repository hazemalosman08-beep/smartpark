import { eligibleSpace } from "./vision/traffic.js";
export const key = "smartpark.driverChoices.v1";
export function readChoices() {
  try {
    const value = JSON.parse(localStorage.getItem(key));
    return {
      accessible: value?.accessible === true,
      ev: value?.ev === true,
      favorites: Array.isArray(value?.favorites)
        ? value.favorites
            .filter(
              (b) => typeof b?.name === "string" && b.centre?.length === 2 && b.centre.every(Number.isFinite),
            )
            .slice(0, 20)
        : [],
    };
  } catch {
    return { accessible: false, ev: false, favorites: [] };
  }
}
export const favoriteId = (b) => b.name + "/" + b.centre.map((n) => n.toFixed(5)).join("/");
export function lotOffer(info, choices = {}) {
  const special = choices.ev || choices.accessible;
  if (!info || info.stale || info.simulated || !info.feed) return null;
  const data = info.feed.reading?.spaces;
  if (!Array.isArray(data)) return null;
  const open = new Set(data.filter(([, s]) => s === "f").map(([id]) => id));
  const stalls = info.feed.calibration?.stalls;
  if (!Array.isArray(stalls) || !stalls.length) return null;
  const type = stalls.filter((s) => eligibleSpace(s, !!choices.accessible, !!choices.ev));
  if (special && !type.length) return null;
  return Math.min(
    info.free,
    type.filter((s) => open.has(s.id) && !info.held?.has(info.feed.id + "|" + s.id)).length,
  );
}

export function readingLabel(info, now) {
  if (info?.simulated) return "Simulated availability";
  if (!info || info.stale) return info?.state === "offline" ? "Camera offline" : "No recent camera update";
  return "Camera checked " + Math.max(0, Math.floor((now - info.at) / 1000)) + " s ago";
}
