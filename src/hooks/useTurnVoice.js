import { useEffect, useRef, useState } from "react";
import { nextPrompt } from "@/lib/vision/prompts";
import { voiceClips } from "@/lib/vision/voiceClips";
import { retainAudio, setLevel, speak, voiceSupported } from "@/lib/vision/turnAudio";

const key = "smartpark.guide.voice";
function prefs() {
  try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
}

export default function useTurnVoice(state) {
  const [enabled, setEnabled] = useState(() => voiceSupported && prefs().enabled === true);
  const [volume, setVolume] = useState(() => Math.min(100, Math.max(5, Number(prefs().volume) || 100)));
  const [error, setError] = useState(false);
  const [testing, setTesting] = useState(false);
  const last = useRef({});
  const cancel = useRef(null);
  const stop = () => { cancel.current?.(); cancel.current = null; };
  const update = (test = false) => {
    const cue = nextPrompt(state, last.current);
    if (!test && (!cue || (cue.id === last.current.id && cue.key === last.current.key && cue.stage === last.current.stage))) return;
    stop();
    const message = test ? { key:"test", text:"Voice directions are on." } : cue;
    const clips = voiceClips(state, message, last.current);
    if (cue) last.current = cue;
    setTesting(test);
    cancel.current = speak(message, clips, volume/100, () => {
      setTesting(false);
      setError(true);
      setEnabled(false);
    }, test ? () => setTesting(false) : null);
  };
  useEffect(() => {
    if (!state.active) return;
    const release = retainAudio();
    return () => { stop(); last.current = {}; release(); };
  }, [state.active]);
  useEffect(() => {
    if (!state.active) return;
    try { localStorage.setItem(key, JSON.stringify({enabled, volume})); } catch { /* private mode */ }
    setLevel(volume/100);
  }, [state.active, enabled, volume]);
  useEffect(() => {
    // Let the volume sample finish in a demo, even if a simulated turn
    // comes up during download. Live maneuvers and reroutes take priority.
    if (testing && state.simulated && state.target?.id === last.current.id && !state.paused) return;
    if (state.active && enabled) update();
  });

  const start = test => {
    last.current = {};
    setError(false);
    setEnabled(true);
    update(test);
  };
  const toggle = () => {
    if (enabled) { stop(); setTesting(false); setEnabled(false); }
    else start(false);
  };
  return { enabled, supported:voiceSupported, error, toggle, volume, setVolume, test:() => start(true) };
}
