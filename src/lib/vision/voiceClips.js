// Small, local vocabulary for mobile browsers without a working speech service.
// Use whole phrases where possible. Bay IDs are spelled out, including leading zeros.
function number(n) {
  if (n < 21) return [String(n)];
  const base = n >= 1000 ? 1000 : n >= 100 ? 100 : 10;
  const part = base === 10 ? [String(n - n%10)] : [...number(Math.floor(n/base)), base === 100 ? "hundred" : "thousand"];
  return n%base ? part.concat(number(n%base)) : part;
}

export function voiceClips({target, next, simulated}, cue, last = {}) {
  if (["paused","empty","test"].includes(cue.key)) return [cue.key];
  const id = String(target?.label || "").toUpperCase().replace(/[ -]/g, "");
  if (!/^[A-Z0-9]{1,8}$/.test(id)) return null;
  if (cue.key === "arrived") return ["arrived", ...id];
  const changed = last.id && last.id !== target.id;
  const prefix = changed ? ["reroute", ...id] : !last.id && simulated ? ["simulation"] : [];
  if (cue.key === "preview") return [...prefix, "preview"];
  const meters = Math.round(next.inMeters);
  if (!Number.isFinite(meters) || meters > 9999) return null;
  // A fast demo can pass a turn before a long distance phrase finishes.
  const imminent = meters <= 6;
  const distance = meters > 6 ? ["in", ...number(meters), "meters"] : [];
  const turn = next.kind === "uturn" ? "uturn-"+next.side : next.kind;
  if (imminent && !changed) {
    if (turn !== "park") return [turn];
    if (next.side !== "ahead") return ["short-"+next.side];
  }
  const action = turn !== "park" ? [turn] : next.side === "ahead"
    ? ["ahead", ...id] : ["space", ...id, "park-"+next.side];
  // On short approaches lead with the instruction. Avoid repeating the ID.
  if (changed && turn === "park" && !distance.length) {
    return next.side === "ahead" ? prefix : [...prefix, "park-"+next.side];
  }
  if (simulated && meters <= 14 && !changed) return [...distance, ...action];
  return [...prefix, ...distance, ...action];
}
