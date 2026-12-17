import { useEffect, useMemo, useState } from "react";
import { lotProjection, matchedFix } from "@/lib/world/mapMatching";

export default function useAislePosition(feed, lot, enabled, startFollowing) {
  const [following,setFollowing] = useState(Boolean(startFollowing));
  const [match,setMatch] = useState(null);
  const [error,setError] = useState("");
  const key = JSON.stringify([feed.auto,feed.placement,feed.calibration?.geo]);
  const project = useMemo(() => {
    const [auto,placement,geo] = JSON.parse(key);
    return lotProjection({auto,placement,calibration:{geo}});
  },[key]);
  const available = Boolean(enabled && project && lot.lanes.length && navigator.geolocation);
  const active = available && following;
  useEffect(() => {
    if (!active) return undefined;
    let timer, last, stopped = false;
    const clear = () => { setMatch(null); setError("GPS uncertain"); };
    const id = navigator.geolocation.watchPosition(fix => {
      if (stopped || last && fix.timestamp < last.timestamp) return;
      const update = matchedFix(fix,project,lot,last);
      if (!update) { clear(); return; }
      last = update;
      setMatch(update);
      setError("");
      clearTimeout(timer);
      timer = setTimeout(clear, Math.max(0,10000-(Date.now()-fix.timestamp)));
    }, err => {
      if (!stopped) { setMatch(null); setError(err.code === 1 ? "Location denied" : "GPS unavailable"); }
    }, {enableHighAccuracy:true,maximumAge:1500,timeout:10000});
    return () => {
      stopped = true;
      clearTimeout(timer);
      navigator.geolocation.clearWatch(id);
      setMatch(null);
      setError("");
    };
  },[active,lot,project]);
  return {available,active,setFollowing,match:active ? match : null,
    message:active ? error || (match ? "GPS matched" : "Locating…") : "Route preview"};
}
