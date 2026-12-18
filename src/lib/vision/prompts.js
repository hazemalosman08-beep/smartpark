// Use complete sentences for the phone's speech engine. Keep the printed
// space ID untouched in the UI, but separate row letters from the number.
import { pointAlong } from "./navigation.js";

const small = "zero one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen".split(" ");
const tens = "x x twenty thirty forty fifty sixty seventy eighty ninety".split(" ");

function bayNumber(digits) {
  // A leading zero is significant. Long numbers are identifiers, not years.
  if (digits.startsWith("0") || digits.length > 2) return [...digits].map(d => small[Number(d)]).join(" ");
  const n = Number(digits);
  if (n < 20) return small[n];
  return tens[Math.floor(n / 10)] + (n % 10 ? " " + small[n % 10] : "");
}

export function spokenSpace(label) {
  const raw = String(label ?? "").trim().slice(0, 40);
  const code = raw.match(/^([a-z]{0,3})[ -]?(\d+)[ -]?([a-z]?)$/i);
  if (!code) return raw;
  const letters = [...code[1].toUpperCase()];
  // Ask the voice to pause between letters and the bay number, especially
  // for labels like A11 where the first letter can sound like an article.
  return [...letters, bayNumber(code[2]), code[3].toUpperCase()].filter(Boolean).join(", ");
}

export function voiceSample(target) {
  const label = spokenSpace(target?.label);
  return label ? "Voice directions are on. Your space is " + label + "." : "Voice directions are on.";
}

export function nextPrompt({target, next, route, unit, paused, preview, simulated, arrived}, last = {}) {
  if (paused) return { key:"paused", text:"Directions paused. Check your location." };
  if (!target) return { key:"empty", text:"No open space is reachable. Directions paused." };
  const id = target.id, label = spokenSpace(target.label);
  const changed = last.id && last.id !== id;
  if (arrived) return { id, key:"arrived", text:"You've arrived at space " + label + "." };
  if (!next || preview) return { id, key:"preview", text:(changed ? "New route to space " : "Route preview for space ") + label + ". Live location is unavailable." };

  const at = pointAlong(route, next.at / unit);
  const place = at ? [Math.round(at.x*unit/3),Math.round(at.y*unit/3)].join(",") : "";
  const park = next.kind === "park";
  const key = park ? "park" : next.kind + place;
  const meters = Math.max(0, Math.round(next.inMeters));
  const stage = meters <= 6 ? 2 : meters <= 24 ? 1 : 0;
  if (last.id === id && last.key === key) {
    // Leave room to finish a sentence when crossing a reminder threshold.
    // A closer maneuver, reroute or GPS warning can still interrupt it.
    if (last.stage >= stage || last.meters - (stage === 2 ? 6 : 24) < (simulated ? 13 : 9)) return null;
  }
  const near = meters <= 6;
  const side = next.side === "left" || next.side === "right" ? next.side : null;
  const distance = near ? "" : "In " + meters + " meters, ";
  let text;
  if (park && side) {
    // Give the driver the side before reading a potentially long identifier.
    text = distance + (near ? "Park" : "park") + " on your " + side + ". Space " + label + ".";
  } else {
    const action = park ? "Park in space " + label : next.text;
    text = distance + (near ? action : action[0].toLowerCase() + action.slice(1)) + ".";
  }
  if (!last.id && !near) {
    if (simulated) text = "Simulation. " + text;
    else if (!park && meters >= 15) text = "Heading to space " + label + ". " + text;
  }
  if (changed && park) text = "Rerouting. " + text;
  if (changed && !park) {
    const reroute = "New route to space " + label + ".";
    text = near ? text + " " + reroute : reroute + " " + text;
  }
  return { id, key, stage, meters, text };
}
