'use client';
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import { record } from '@/lib/media';
import { useT } from '@/lib/i18n';
import { Icon, ItemIcon } from './Icon';

/**
 * Full-screen listening moment. The rings breathe with your voice, so people can see the phone is hearing them.
 * examples: [{ icon, label }] shown as pictures ("say it like this") for people who don't read much.
 * autoStop: finish by itself after you stop talking (search); off for long bills with pauses.
 * onPick(example): tapping a picture searches it straight away (also the way out when the mic is blocked).
 * onType(): "type instead", shown when the mic can't be used.
 * Calls onDone(dataURL).
 */
export function Recorder({ open, onDone, onCancel, hint, examples = [], autoStop = false, onPick, onType }) {
  const { t } = useT();
  const still = useReducedMotion();
  const recRef = useRef(null);
  const [lvl, setLvl] = useState(0);
  const [err, setErr] = useState('');
  const [secs, setSecs] = useState(0);
  const [heard, setHeard] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!open) return;
    let raf, alive = true, smooth = 0, spokeAt = 0, quietSince = 0, frame = 0;
    const started = Date.now();
    setErr(''); setSecs(0); setHeard(false); setDone(false); setLvl(0);
    record().then((r) => {
      if (!alive) return r.cancel();
      recRef.current = r;
      const tick = () => {
        const l = r.level(), now = Date.now();
        smooth = smooth * 0.7 + l * 0.3;
        if (++frame % 2 === 0) setLvl(smooth); // ~30 fps is plenty for the rings, and kind to cheap phones
        if (l > 0.16) { if (!spokeAt) { spokeAt = now; setHeard(true); } quietSince = 0; }
        else if (spokeAt && !quietSince) quietSince = now;
        setSecs(Math.floor((now - started) / 1000));
        const quietLongEnough = autoStop && spokeAt && quietSince && now - spokeAt > 600 && now - quietSince > 1400;
        if (quietLongEnough || now - started > (autoStop ? 15000 : 20000)) return finish();
        raf = requestAnimationFrame(tick);
      };
      tick();
    }).catch(() => setErr(t('mic_denied')));
    return () => { alive = false; cancelAnimationFrame(raf); recRef.current?.cancel(); recRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  async function finish() {
    const r = recRef.current;
    recRef.current = null;
    if (!r) return;
    setDone(true);
    const url = await r.stop();
    onDone(url);
  }

  const ring = (k) => (still ? 1 : 1 + Math.min(1, lvl * 1.6) * (0.18 + k * 0.16));
  const close = () => { recRef.current?.cancel(); recRef.current = null; };

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[80] flex flex-col items-center bg-fg px-6 pb-[max(28px,env(safe-area-inset-bottom))] pt-6 text-d-bg"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
          <button onClick={() => { close(); onCancel(); }} aria-label={t('cancel')}
            className="absolute right-4 top-4 grid h-11 w-11 place-items-center rounded-full bg-white/10 text-d-bg">
            <Icon name="X" />
          </button>

          <div className="mt-[9vh] text-center">
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={err ? 'err' : done ? 'done' : heard ? 'heard' : 'say'} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.16 }}
                className="font-serifkn text-[34px] leading-tight">
                {err || (done ? t('rec_got') : heard ? t('rec_hear') : t('listening'))}
              </motion.div>
            </AnimatePresence>
            {hint && !err && !examples.length && <div className="mt-2 text-[15px] text-d-bg/60">{hint}</div>}
            {err && <div className="mx-auto mt-2 max-w-[300px] text-[14.5px] leading-relaxed text-d-bg/60">{t('rec_denied_s')}</div>}
          </div>

          {/* the voice orb: rings swell with how loud you speak */}
          <div className="relative my-auto grid h-[220px] w-[220px] place-items-center">
            {[2, 1, 0].map((k) => (
              <span key={k} className="absolute rounded-full border border-white/15"
                style={{ width: 120 + k * 46, height: 120 + k * 46, transform: `scale(${ring(k)})`, transition: 'transform 90ms linear', background: k === 0 ? 'rgba(255,255,255,.06)' : 'transparent' }} />
            ))}
            {err ? (
              <span className="relative grid h-[104px] w-[104px] place-items-center rounded-full bg-white/10 text-d-bg/70"><Icon name="MicOff" size={38} /></span>
            ) : (
              <motion.button onClick={finish} whileTap={{ scale: 0.94 }} aria-label={t('tap_stop')}
                className={`relative grid h-[104px] w-[104px] place-items-center rounded-full transition-colors duration-300 bg-d-bg text-fg`}>
                <Icon name={done || heard ? 'Check' : 'Mic'} size={40} strokeWidth={done ? 3 : 2.2} />
              </motion.button>
            )}
          </div>

          {examples.length > 0 && (
            <div className="w-full max-w-sm">
              <div className="text-center text-[12px] font-semibold uppercase tracking-[.1em] text-d-bg/45">{t(err ? 'rec_tap_pic' : 'rec_try')}</div>
              <div className="mt-3 grid grid-cols-3 gap-2.5">
                {examples.slice(0, 3).map((e, i) => (
                  <motion.button key={e.label} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + i * 0.08 }}
                    whileTap={{ scale: 0.95 }} disabled={!onPick} onClick={() => { close(); onPick?.(e); }}
                    className="flex flex-col items-center gap-1.5 rounded-[20px] bg-white/[.07] px-2 py-3">
                    <span className="grid h-14 w-14 place-items-center rounded-2xl bg-d-bg"><ItemIcon icon={e.icon} id={e.id} size={44} /></span>
                    <span className="w-full truncate text-center text-[13px] font-semibold">“{e.label}”</span>
                  </motion.button>
                ))}
              </div>
            </div>
          )}

          {err ? (
            onType && <button onClick={() => { close(); onType(); }} className="dbtn mt-5 h-12 w-full max-w-sm bg-d-bg text-[15px] text-fg"><Icon name="Keyboard" size={18} />{t('rec_type')}</button>
          ) : (
            <div className="mt-5 text-[13px] tabular text-d-bg/50">
              {autoStop ? t('rec_auto') : t('tap_stop')} · 0:{String(secs).padStart(2, '0')}
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
