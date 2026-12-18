// Use a single native utterance for each maneuver. Voice names and IDs
// vary by device, and on mobile the list can initially be empty.
export function voiceID(v) {
  return v.voiceURI || v.lang + "/" + v.name;
}

// iOS can give compact and downloaded versions the same display name.
export function voiceName(v) {
  const tier = v.voiceURI?.match(/(?:^|[.\s_-])(enhanced|premium)(?:[.\s_-]|$)/i)?.[1];
  if (!tier || /enhanced|premium/i.test(v.name)) return v.name;
  return v.name + (tier.toLowerCase() === "premium" ? " (Premium)" : " (Enhanced)");
}

function rank(v) {
  const desc = v.name + " " + v.voiceURI;
  // Apple also exposes novelty voices and very old compact synthesizers.
  if (/\b(albert|bad news|bahh|bells|boing|bubbles|cellos|deranged|good news|hysterical|jester|junior|organ|superstar|trinoids|whisper|wobble|zarvox)\b/i.test(v.name)) return -1;
  // Prefer a downloaded premium voice over a familiar compact voice.
  const quality = /premium|neural|natural|siri/i.test(desc) ? 60 : /enhanced/i.test(desc) ? 40 : 0;
  const samantha = /samantha/i.test(desc);
  return (v.localService ? 100 : 0) + quality +
    (/^en[-_]US$/i.test(v.lang) ? 20 : 0) + (samantha ? 10 : 0) +
    (v.default ? 4 : 0) + (/ava|zoe|allison/i.test(desc) ? 2 : 0);
}

export function englishVoices(synth) {
  const choices = new Map();
  for (const v of synth?.getVoices?.() || []) {
    if (!/^en(?:[-_]|$)/i.test(v.lang) || rank(v) < 0) continue;
    choices.set(voiceID(v), v);
  }
  return [...choices.values()].sort((a,b) => rank(b) - rank(a) || a.name.localeCompare(b.name));
}

export function selectVoice(voices, preferred) {
  return voices.find(v => voiceID(v) === preferred) || voices[0] || null;
}

export function retainPlayback() {
  const session = navigator.audioSession;
  if (!session) return;
  try {
    const old = session.type;
    session.type = "playback";
    return () => {
      try { if (session.type === "playback") session.type = old; } catch { /* unsupported */ }
    };
  } catch { /* older iOS */ }
}

// Start synchronously within the tap handler on iOS. Cancellation invalidates
// callbacks before touching the browser queue, including delayed WebKit errors.
export function speak({ text, voice, level, rate = 0.9, onFailure, onEnd }, browser = window) {
  const synth = browser.speechSynthesis;
  let active, timer;
  function clear(cancel = false) {
    clearTimeout(timer);
    if (!active) return;
    active.onstart = active.onend = active.onerror = null;
    active = null;
    if (cancel) synth.cancel();
  }
  function play(choice) {
    let started = false;
    function fail(error) {
      clear(true);
      // A downloaded voice can disappear or fail to load. Try the device
      // default once, without replaying an instruction already in progress.
      if (choice && !started && error !== "not-allowed") play(null);
      else onFailure();
    }
    try {
      const u = new browser.SpeechSynthesisUtterance(text);
      active = u;
      u.lang = choice?.lang?.replace("_", "-") || "en-US";
      u.volume = level;
      u.rate = rate;
      u.pitch = 1;
      if (choice) u.voice = choice;
      u.onstart = () => {
        if (active !== u) return;
        started = true;
        clearTimeout(timer);
        // Some mobile engines omit onend after an audio interruption.
        timer = setTimeout(() => { if (active === u) { clear(true); onEnd?.(); } }, 12000);
      };
      u.onend = () => { if (active === u) { clear(); onEnd?.(); } };
      u.onerror = e => { if (active === u) fail(e.error); };
      timer = setTimeout(() => { if (active === u) fail("timeout"); }, 3000);
      if (synth.paused) synth.resume();
      synth.speak(u);
    } catch { fail("unavailable"); }
  }
  play(voice);
  return () => clear(true);
}
