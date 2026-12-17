import { useEffect, useRef, useState } from "react";
import { nextPrompt } from "@/lib/vision/prompts";

// Start speech from a tap so mobile browsers can unlock audio. Only keep
// speech active for this trip and drop obsolete instructions immediately.
export default function useTurnVoice(state) {
  const [enabled, setEnabled] = useState(false);
  const [error, setError] = useState(false);
  const last = useRef({});
  const current = useRef(null);
  const supported = Boolean(window.speechSynthesis && window.SpeechSynthesisUtterance);
  const stop = () => {
    if (current.current) {
      current.current.onerror = null;
      current.current = null;
      window.speechSynthesis.cancel();
    }
  };
  const update = () => {
    const cue = nextPrompt(state,last.current);
    if (!cue || (cue.id === last.current.id && cue.key === last.current.key && cue.stage === last.current.stage)) return;
    last.current = cue;
    stop();
    const fail = () => { setError(true); setEnabled(false); };
    try {
      const speech = new window.SpeechSynthesisUtterance(cue.text);
      speech.lang = "en-US";
      const synth = window.speechSynthesis;
      const voice = synth.getVoices?.().find(v => v.localService && v.lang?.startsWith("en"));
      if (voice) speech.voice = voice;
      speech.onerror = fail;
      speech.onend = () => { if (current.current === speech) current.current = null; };
      current.current = speech;
      synth.speak(speech);
    } catch { fail(); }
  };
  useEffect(() => { if (enabled) update(); });
  useEffect(() => () => stop(), []);
  const toggle = () => {
    if (enabled) { stop(); setEnabled(false); return; }
    if (!supported) return;
    last.current = {};
    setError(false);
    setEnabled(true);
    update();
  };
  return {enabled, supported, error, toggle};
}
