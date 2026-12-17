// A turn is keyed by its position, not its changing distance from the car.
import { pointAlong } from "./navigation.js";

export function nextPrompt({target, next, route, unit, paused, preview, simulated, arrived}, last = {}) {
  if (paused) return { key:"paused", text:"Live directions paused. Check your location." };
  if (!target) return { key:"empty", text:"No reachable open space. Guidance paused." };
  const label = String(target.label).slice(0,24);
  const prefix = last.id && last.id !== target.id ? "New route to space " + label + ". " :
    !last.id ? (simulated ? "Simulation. " : "") + "Space " + label + ". " : "";
  if (arrived) return { id:target.id,key:"arrived",text:"You have arrived at space " + label + "." };
  if (!next || preview) return { id:target.id,key:"preview",text:prefix+"Route preview. Live position unavailable." };
  const at = pointAlong(route,next.at/unit);
  const place = at ? [Math.round(at.x*unit/3),Math.round(at.y*unit/3)].join(",") : "";
  const key = next.kind === "park" ? "park" : next.kind+place;
  const meters = Math.round(next.inMeters);
  const stage = meters <= 6 ? 2 : meters <= 24 ? 1 : 0;
  // No repeat on a small GPS reversal, or while stopped before a turn.
  if (last.id === target.id && last.key === key && last.stage >= stage) return null;
  const action = next.kind === "park"
    ? (next.side === "ahead" ? "Park in space "+label : "Space "+label+" is on your "+next.side)
    : next.text;
  return { id:target.id,key,stage,text:prefix+(meters > 6 ? "In "+meters+" meters, " : "")+action+"." };
}
