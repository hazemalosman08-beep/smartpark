import index from "./guide-voice.json";

// Retain the unlocked context across a route remount (Shuffle). Release it
// promptly when leaving the guide so other audio can resume normally.
let session;
let dispose;
const Audio = window.AudioContext || window.webkitAudioContext;
const native = window.speechSynthesis && window.SpeechSynthesisUtterance;
export const voiceSupported = Boolean(Audio || native);

function openSession() {
  if (session) return session;
  const ctx = new Audio();
  const gain = ctx.createGain();
  gain.connect(ctx.destination);
  const previous = navigator.audioSession?.type;
  try {
    if (previous) navigator.audioSession.type = "playback";
  } catch { /* older iOS */ }
  session = { ctx, gain, previous };
  return session;
}

export function retainAudio() {
  clearTimeout(dispose);
  return () => {
    dispose = setTimeout(() => {
      if (!session) return;
      const { ctx, previous } = session;
      session = null;
      ctx.close().catch(() => {});
      try {
        if (previous && navigator.audioSession?.type === "playback") navigator.audioSession.type = previous;
      } catch { /* unsupported */ }
    }, 500);
  };
}

export function setLevel(level) {
  if (session) session.gain.gain.value = level;
}

async function load(ctx) {
  const response = await fetch(new URL("./guide-voice.mp3", import.meta.url));
  if (!response.ok) throw new Error("Missing voice asset");
  return ctx.decodeAudioData(await response.arrayBuffer());
}

// Play immediately from the tap handler. Each instruction owns a cancellation
// handle, including while resume(), download or decoding is still pending.
export function speak(cue, clips, level, onFailure, onEnd) {
  let stopped = false, utterance, timer;
  const nodes = [];
  function stop() {
    stopped = true;
    clearTimeout(timer);
    for (const node of nodes) { node.onended = null; node.stop(); }
    if (utterance) {
      utterance.onerror = utterance.onend = null;
      window.speechSynthesis.cancel();
    }
  }
  function fail() {
    if (!stopped) { stop(); onFailure(); }
  }
  function fallback() {
    if (stopped) return;
    if (!native) return fail();
    try {
      const synth = window.speechSynthesis;
      utterance = new window.SpeechSynthesisUtterance(cue.text);
      utterance.lang = "en-US";
      utterance.volume = level;
      const voice = synth.getVoices?.().find(v => v.localService && v.lang?.startsWith("en"));
      if (voice) utterance.voice = voice;
      utterance.onerror = fail;
      utterance.onstart = () => clearTimeout(timer);
      utterance.onend = () => { clearTimeout(timer); utterance = null; onEnd?.(); };
      timer = setTimeout(fail, 3000);
      synth.resume?.();
      synth.speak(utterance);
    } catch { fail(); }
  }
  async function play() {
    if (!Audio || !clips?.length || !clips.every(k => Array.isArray(index[k]))) return fallback();
    const s = openSession();
    const { ctx, gain } = s;
    setLevel(level);
    // Safari can leave resume pending indefinitely until another gesture.
    const unlocked = ctx.resume();
    timer = setTimeout(fail, 4000);
    s.buffer ??= load(ctx).catch(error => { s.buffer = null; throw error; });
    const [buffer] = await Promise.all([s.buffer, unlocked]);
    if (stopped) return;
    clearTimeout(timer);
    if (ctx.state !== "running") return fail();
    let at = ctx.currentTime + 0.025;
    for (const key of clips) {
      const [offset, duration] = index[key];
      const node = ctx.createBufferSource();
      node.buffer = buffer;
      node.connect(gain);
      node.start(at, offset, duration);
      nodes.push(node);
      at += duration;
    }
    nodes[nodes.length - 1].onended = onEnd;
  }
  play().catch(() => { clearTimeout(timer); fallback(); });
  return stop;
}
