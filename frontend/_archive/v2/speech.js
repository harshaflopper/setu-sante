'use client';
// Voice helpers for the prototype: browser speech recognition (Kannada), browser speech
// for replies, and a live microphone level for the rangoli.
// In the real app replies come from the ElevenLabs Kannada voice (Aisiri).

import { ITEMS } from './data';

export function canListen() {
  return typeof window !== 'undefined' && !!(window.SpeechRecognition || window.webkitSpeechRecognition);
}

// Resolves with the transcript, or '' if nothing was heard.
export function listenOnce(lang = 'kn-IN', { onInterim } = {}) {
  return new Promise((resolve, reject) => {
    const SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    if (!SR) return reject(new Error('no-speech-recognition'));
    const r = new SR();
    r.lang = lang;
    r.interimResults = true;
    r.maxAlternatives = 1;
    let finalText = '';
    r.onresult = (e) => {
      let interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const t = e.results[i][0].transcript;
        if (e.results[i].isFinal) finalText += t;
        else interim += t;
      }
      if (onInterim) onInterim(finalText || interim);
    };
    r.onerror = (e) => (e.error === 'no-speech' ? resolve('') : reject(new Error(e.error)));
    r.onend = () => resolve(finalText.trim());
    r.start();
    listenOnce.stop = () => r.stop();
  });
}

// Speak a reply. Uses a Kannada voice if the device has one, otherwise stays silent
// (the words are always on screen too).
export function speak(text, { lang = 'kn-IN', onBoundary, onEnd } = {}) {
  if (typeof window === 'undefined' || !window.speechSynthesis) {
    if (onEnd) onEnd(false);
    return false;
  }
  const voices = window.speechSynthesis.getVoices();
  const voice = voices.find((v) => v.lang === lang) || voices.find((v) => v.lang.startsWith(lang.slice(0, 2)));
  if (!voice) {
    if (onEnd) onEnd(false);
    return false;
  }
  window.speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.voice = voice;
  u.lang = voice.lang;
  u.rate = 0.95;
  if (onBoundary) u.onboundary = (e) => onBoundary(e.charIndex);
  u.onend = () => onEnd && onEnd(true);
  window.speechSynthesis.speak(u);
  return true;
}

export function stopSpeaking() {
  if (typeof window !== 'undefined' && window.speechSynthesis) window.speechSynthesis.cancel();
}

// Live microphone level 0..1 for the rangoli. Returns a stop function.
export async function micLevel(onLevel) {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const ctx = new (window.AudioContext || window.webkitAudioContext)();
  const src = ctx.createMediaStreamSource(stream);
  const analyser = ctx.createAnalyser();
  analyser.fftSize = 512;
  src.connect(analyser);
  const data = new Uint8Array(analyser.fftSize);
  let raf;
  const loop = () => {
    analyser.getByteTimeDomainData(data);
    let sum = 0;
    for (let i = 0; i < data.length; i++) {
      const v = (data[i] - 128) / 128;
      sum += v * v;
    }
    onLevel(Math.min(1, Math.sqrt(sum / data.length) * 4));
    raf = requestAnimationFrame(loop);
  };
  loop();
  return () => {
    cancelAnimationFrame(raf);
    stream.getTracks().forEach((t) => t.stop());
    ctx.close();
  };
}

// Find the item a person asked for, in Kannada, Kanglish or English.
export function matchItem(text) {
  if (!text) return null;
  const q = ` ${text.toLowerCase().replace(/[.,!?।]/g, ' ').replace(/\s+/g, ' ').trim()} `;
  let best = null;
  for (const item of ITEMS) {
    for (const w of item.words) {
      const word = w.toLowerCase();
      if (q.includes(word) && (!best || word.length > best.len)) best = { item, len: word.length };
    }
  }
  return best ? best.item : null;
}
