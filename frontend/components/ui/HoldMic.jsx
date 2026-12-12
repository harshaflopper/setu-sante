'use client';
// Tap to talk: tap once and speak; it stops by itself after a short silence (or tap again). Calls onAudio(dataUrl).
// (It used to be hold-to-speak. On phones a finger lifted before the mic opened, the first-time permission popup,
// or a small slide lost the recording, and people thought their voice was not understood.)
import { useEffect, useRef, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n';
import { vibrate, clientLog } from '@/lib/client';
import { record } from '@/lib/media';

const SILENCE_MS = 1700;   // this long quiet after speaking = done
const MAX_MS = 25000;
const TALK = 0.18;         // level that counts as speech

// The phone's own speech-to-text (Chrome on Android does Kannada, kn-IN): words appear live while he speaks, and only
// text goes to our AI (about 1 s). Sending audio to Gemini took ~40 s on many days (measured 2026-12-12), so audio
// is only the fallback for phones without it.
const SR = typeof window !== 'undefined' ? window.SpeechRecognition || window.webkitSpeechRecognition : null;

export function useTapMic({ onAudio, onText, busy }) {
  const { t, lang } = useT();
  const srRef = useRef(null);
  const noSR = useRef(false);
  const toast = useToast();
  const ref = useRef(null);       // {r, at, spoke, quietSince}
  const starting = useRef(false);
  const stopAsked = useRef(false);
  const [rec, setRec] = useState(null); // {bars}

  function listen() {
    const r = new SR();
    r.lang = lang === 'en' ? 'en-IN' : 'kn-IN';
    r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
    let final = '', interim = '', err = null;
    r.onresult = (e) => {
      interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const x = e.results[i];
        if (x.isFinal) final += `${x[0].transcript} `; else interim += x[0].transcript;
      }
      setRec({ text: `${final}${interim}`.trim() });
    };
    r.onerror = (e) => { err = e.error; clientLog('sr_error', { err: e.error }); };
    r.onend = () => {
      srRef.current = null; setRec(null); vibrate(12);
      const said = `${final}${interim}`.trim();
      clientLog('sr_end', { said: said.slice(0, 80), err, lang: r.lang });
      if (said) return onText(said);
      if (err && !['no-speech', 'aborted'].includes(err)) { noSR.current = true; return start(); } // speech service failed: record audio instead
      toast({ title: t('mic_nothing') });
    };
    srRef.current = r;
    try { r.start(); vibrate(15); setRec({ text: '' }); clientLog('sr_start', { lang: r.lang }); } catch (e) { clientLog('sr_start_fail', { m: String(e?.message || e) }); srRef.current = null; noSR.current = true; start(); }
  }

  async function stop() {
    if (srRef.current) { srRef.current.stop(); return; }
    if (starting.current) { stopAsked.current = true; return; } // tapped again while the mic was still opening
    const cur = ref.current;
    ref.current = null;
    setRec(null);
    if (!cur) return;
    vibrate(12);
    if (!cur.spoke && Date.now() - cur.at < 1200) { cur.r.cancel(); return; }
    onAudio(await cur.r.stop());
  }
  async function start() {
    if (ref.current || starting.current || srRef.current || busy) return;
    if (SR && onText && !noSR.current) return listen();
    clientLog('rec_start', { sr: !!SR, onText: !!onText, noSR: noSR.current });
    starting.current = true; stopAsked.current = false;
    let r;
    try { r = await record(); } catch { starting.current = false; toast({ title: t('mic_denied'), tone: 'bad' }); return; }
    starting.current = false;
    ref.current = { r, at: Date.now(), spoke: false, quietSince: Date.now() };
    vibrate(15);
    if (stopAsked.current) return stop();
    const bars = Array(28).fill(0.08);
    setRec({ bars });
    const tick = () => {
      const cur = ref.current;
      if (!cur) return;
      const lv = r.level(), now = Date.now();
      bars.push(Math.max(0.08, lv)); bars.shift();
      setRec({ bars: [...bars] });
      if (lv > TALK) { cur.spoke = true; cur.quietSince = now; }
      if ((cur.spoke && now - cur.quietSince > SILENCE_MS) || now - cur.at > MAX_MS) return stop();
      requestAnimationFrame(tick);
    };
    tick();
  }
  useEffect(() => () => { ref.current?.r.cancel(); ref.current = null; try { srRef.current?.abort(); } catch {} }, []);
  return { rec, toggle: () => (ref.current || starting.current || srRef.current ? stop() : start()) };
}

export function HoldMic({ onAudio, onText, busy, label, className = '', dark = true }) {
  const { t } = useT();
  const { rec, toggle } = useTapMic({ onAudio, onText, busy });
  return (
    <button onClick={toggle} disabled={busy && !rec} onContextMenu={(e) => e.preventDefault()}
      className={`relative flex select-none items-center justify-center gap-2.5 overflow-hidden rounded-2xl transition disabled:opacity-60 ${rec ? 'scale-[1.02] bg-pr text-white' : dark ? 'bg-pr text-white' : 'bg-d-2 text-fg'} ${className}`}>
      {rec && !rec.bars ? (
        <span className="flex min-w-0 items-center gap-2 px-3">
          <span className="relative grid h-3 w-3 shrink-0 place-items-center"><span className="absolute inset-0 animate-ping rounded-full bg-sky" /><span className="h-2.5 w-2.5 rounded-full bg-sky" /></span>
          <span className="truncate text-[15px] font-semibold">{rec.text || t('mic_tap_done')}</span>
        </span>
      ) : rec ? (
        <><span className="flex h-8 items-center gap-[3px]">{rec.bars.map((b, i) => <span key={i} className="w-[3px] rounded-full bg-d-bg" style={{ height: `${Math.round(b * 100)}%` }} />)}</span>
          <span className="text-[14px] font-semibold">{t('mic_tap_done')}</span></>
      ) : busy ? (
        <><span className="h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent" /><span className="text-[15.5px] font-semibold">{t('understanding')}</span></>
      ) : (<><Icon name="Mic" size={22} /><span className="text-[15.5px] font-semibold">{label || t('iv_hold')}</span></>)}
    </button>
  );
}
