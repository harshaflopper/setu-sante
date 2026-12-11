'use client';
// Confirmation the way shopkeepers already trust it from Paytm / PhonePe soundboxes:
// a short tone, a buzz, and the result said aloud in Kannada. Uses the phone's own voice (free, offline).
// Turn the voice off with localStorage ss_voice = 'off'.

let ctx = null;

export function chime() {
  try {
    ctx ||= new (window.AudioContext || window.webkitAudioContext)();
    const t = ctx.currentTime;
    [[880, 0], [1318.5, 0.1]].forEach(([f, d]) => {
      const o = ctx.createOscillator();
      const g = ctx.createGain();
      o.type = 'sine';
      o.frequency.value = f;
      g.gain.setValueAtTime(0.0001, t + d);
      g.gain.exponentialRampToValueAtTime(0.16, t + d + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + d + 0.32);
      o.connect(g).connect(ctx.destination);
      o.start(t + d);
      o.stop(t + d + 0.34);
    });
  } catch {}
}

export function buzz(p = [18, 40, 18]) {
  try { navigator.vibrate?.(p); } catch {}
}

function voiceFor(lang) {
  const all = window.speechSynthesis?.getVoices?.() || [];
  if (lang === 'kn') return all.find((v) => v.lang === 'kn-IN') || all.find((v) => v.lang?.startsWith('kn')) || null;
  return all.find((v) => v.lang === 'en-IN') || all.find((v) => v.lang?.startsWith('en')) || null;
}

/** Say a short line. Returns false when this phone has no voice for the language (then only the tone plays). */
export function speak(text, lang = 'kn') {
  try {
    const s = window.speechSynthesis;
    if (!s || !text || localStorage.getItem('ss_voice') === 'off') return false;
    const v = voiceFor(lang);
    if (!v) return false;
    s.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = v;
    u.lang = v.lang;
    u.rate = 1;
    s.speak(u);
    return true;
  } catch {
    return false;
  }
}

/** The "done" moment after a bill, udhaar or stock-in: tone + buzz, then the line said aloud. */
export function confirmDone(say, lang) {
  chime();
  buzz();
  if (say) setTimeout(() => speak(say, lang), 380);
}

// some phones load voices late
if (typeof window !== 'undefined' && window.speechSynthesis) window.speechSynthesis.onvoiceschanged = () => {};

/**
 * Read a longer script (the paper's one-minute bulletin) with the phone's own voice. Split into sentences because
 * some Android phones stop a single long utterance after ~15 s. Returns a stop() function, or null when the phone
 * has no voice for the language.
 */
export function speakLong(text, lang = 'kn', onEnd) {
  try {
    const s = window.speechSynthesis;
    const v = s && text ? voiceFor(lang) : null;
    if (!v) return null;
    s.cancel();
    const parts = text.split(/(?<=[.!?।])\s+/).map((x) => x.trim()).filter(Boolean);
    let stopped = false;
    parts.forEach((p, i) => {
      const u = new SpeechSynthesisUtterance(p);
      u.voice = v; u.lang = v.lang; u.rate = 0.96;
      if (i === parts.length - 1) u.onend = () => { if (!stopped) onEnd?.(); };
      s.speak(u);
    });
    return () => { stopped = true; s.cancel(); };
  } catch {
    return null;
  }
}
