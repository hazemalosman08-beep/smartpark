import { useEffect, useRef, useState } from "react";
import { nextPrompt, voiceSample } from "@/lib/vision/prompts";
import { englishVoices, retainPlayback, selectVoice, speak, voiceID } from "@/lib/vision/turnAudio";

const key = "smartpark.guide.voice";
function prefs() {
  try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
}

export default function useTurnVoice(state) {
  const synth = window.speechSynthesis;
  const supported = Boolean(synth && window.SpeechSynthesisUtterance);
  const [enabled, setEnabled] = useState(() => supported && prefs().enabled === true);
  const [volume, setVolume] = useState(() => Math.min(100, Math.max(5, Number(prefs().volume) || 100)));
  const [preferred, setPreferred] = useState(() => prefs().preferred || "");
  const [rate, setRate] = useState(() => {
    const saved = prefs().rate;
    return [0.8, 0.9, 1].includes(saved) ? saved : 0.9;
  });
  const [voices, setVoices] = useState([]);
  const [error, setError] = useState(false);
  const [testing, setTesting] = useState(false);
  const last = useRef({});
  const cancel = useRef(null);
  const release = useRef(null);
  const stop = () => { cancel.current?.(); cancel.current = null; };
  const reset = () => {
    stop();
    release.current?.();
    release.current = null;
    last.current = {};
  };

  useEffect(() => {
    if (!state.active || !supported) return;
    const refresh = () => setVoices(englishVoices(synth));
    refresh();
    synth.addEventListener?.("voiceschanged", refresh);
    return () => {
      synth.removeEventListener?.("voiceschanged", refresh);
      reset();
    };
  }, [state.active, supported, synth]);
  useEffect(() => {
    if (!state.active) return;
    try { localStorage.setItem(key, JSON.stringify({enabled, volume, preferred, rate})); } catch { /* private mode */ }
  }, [state.active, enabled, volume, preferred, rate]);

  const update = (test = false) => {
    const cue = nextPrompt(state, last.current);
    if (!test && (!cue || (cue.id === last.current.id && cue.key === last.current.key && cue.stage === last.current.stage))) return;
    // Arrival can land halfway through the final bay number. Let that
    // sentence finish without repeating it. A new target or GPS warning
    // still interrupts immediately.
    if (!test && !testing && cancel.current && cue.key === "arrived" &&
        last.current.key === "park" && last.current.id === cue.id) {
      last.current = cue;
      return;
    }
    stop();
    if (cue) last.current = cue;
    setTesting(test);
    release.current ??= retainPlayback();
    // Query again on a gesture. Some phones only list voices after a tap.
    const available = englishVoices(synth);
    if (!voices.length && available.length) setVoices(available);
    cancel.current = speak({
      text: test ? voiceSample(state.target) : cue.text,
      voice: selectVoice(available, preferred),
      level: volume / 100,
      rate,
      onFailure: () => {
        reset();
        setTesting(false);
        setError(true);
        setEnabled(false);
      },
      onEnd: () => {
        cancel.current = null;
        if (test) setTesting(false);
      },
    });
  };

  useEffect(() => {
    // Keep a test sentence intact in a demo. Live maneuvers, reroutes
    // and a lost position always take priority.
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
    if (enabled) { reset(); setTesting(false); setEnabled(false); }
    else start(false);
  };
  return {
    enabled, supported, error, toggle, volume, setVolume, rate, setRate, test:() => start(true),
    voices, preferred:voices.some(v => voiceID(v) === preferred) ? preferred : "", setPreferred,
  };
}
