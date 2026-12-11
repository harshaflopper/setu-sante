'use client';
// Expressive kit shared by both apps: springs, count-up numbers, the live pill (the data loop as it happens),
// the drawn success tick (the UPI "done" moment) and the agent chips (which AI did what).
import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { AnimatePresence, animate, motion, useReducedMotion } from 'framer-motion';
import { Icon } from './Icon';

// Material 3 Expressive style springs: quick for small things, a little bounce for the big moment.
export const SPRING = { type: 'spring', stiffness: 420, damping: 32 };
export const SPRING_BOUNCY = { type: 'spring', stiffness: 300, damping: 18 };

/** Number that counts up to its value (money, counts). Respects "reduce motion". */
export function CountUp({ value, format = (n) => Math.round(n).toLocaleString('en-IN'), duration = 0.8, className }) {
  const ref = useRef(null);
  const from = useRef(0);
  const reduce = useReducedMotion();
  useEffect(() => {
    const el = ref.current;
    const to = Number(value) || 0;
    if (!el) return;
    if (reduce) { el.textContent = format(to); from.current = to; return; }
    const c = animate(from.current, to, { duration, ease: [0.2, 0.8, 0.2, 1], onUpdate: (v) => { el.textContent = format(v); } });
    from.current = to;
    return () => c.stop();
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return <span ref={ref} className={className}>{format(0)}</span>;
}

// ---------------------------------------------------------------- live pill
const LiveCtx = createContext(() => {});
export const useLive = () => useContext(LiveCtx);

/**
 * Dynamic-Island style pill at the top. Rests as a small "live" capsule; grows with a spring when
 * something happens (a search nearby, a payment, stock changing) and shrinks back after a few seconds.
 */
export function LivePillProvider({ children }) {
  const [ev, setEv] = useState(null);
  const timer = useRef(null);
  const push = useCallback((e) => {
    clearTimeout(timer.current);
    setEv({ id: Math.random().toString(36).slice(2), ...e });
    timer.current = setTimeout(() => setEv(null), e.ms || 4200);
  }, []);
  return (
    <LiveCtx.Provider value={push}>
      {children}
      <LivePillView ev={ev} onClick={() => { ev?.onClick?.(); setEv(null); }} />
    </LiveCtx.Provider>
  );
}

function LivePillView({ ev, onClick }) {
  const [rest, setRest] = useState(null);
  useEffect(() => {
    const on = (e) => setRest(e.detail);
    window.addEventListener('ss-live-rest', on);
    return () => window.removeEventListener('ss-live-rest', on);
  }, []);
  if (!ev && !rest) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 top-0 z-[85] flex justify-center pt-[max(8px,env(safe-area-inset-top))]">
      <motion.button layout onClick={onClick} transition={SPRING_BOUNCY}
        className="pointer-events-auto flex items-center gap-2.5 overflow-hidden rounded-full bg-[#0B0C0F] text-white shadow-e3"
        style={{ padding: ev ? '8px 16px 8px 8px' : '6px 12px 6px 8px' }}>
        <motion.span layout className={`relative grid shrink-0 place-items-center rounded-full ${ev?.tone === 'bad' ? 'bg-hot' : ev ? 'bg-white text-[#0B0C0F]' : 'bg-white/15'}`} style={{ width: ev ? 30 : 18, height: ev ? 30 : 18 }}>
          {ev ? <Icon name={ev.icon || 'Radio'} size={16} /> : <span className="livedot h-1.5 w-1.5 rounded-full bg-white" />}
        </motion.span>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span key={ev?.id || 'rest'} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}
            className={`max-w-[270px] truncate text-left ${ev ? 'text-[13.5px] font-semibold' : 'text-[12px] font-medium text-white/75'}`}>
            {ev ? ev.text : rest}
          </motion.span>
        </AnimatePresence>
      </motion.button>
    </div>
  );
}

/** Set the pill's resting text ("14 shops live", "6 searches near you"). */
export const setLiveRest = (text) => { try { window.dispatchEvent(new CustomEvent('ss-live-rest', { detail: text })); } catch {} };

// ---------------------------------------------------------------- success tick
/** Big drawn tick in a blue circle: the same "done" moment people know from UPI apps. */
export function SuccessTick({ size = 88 }) {
  return (
    <motion.div initial={{ scale: 0.4, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={SPRING_BOUNCY}
      className="relative grid place-items-center rounded-full bg-pr text-white" style={{ width: size, height: size }}>
      <motion.span className="absolute inset-0 rounded-full bg-pr" initial={{ scale: 1, opacity: 0.45 }} animate={{ scale: 1.7, opacity: 0 }} transition={{ duration: 0.9, delay: 0.15 }} />
      <svg width={size * 0.5} height={size * 0.5} viewBox="0 0 24 24" fill="none">
        <motion.path d="M4.5 12.5l5 5L19.5 7" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
          initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.45, delay: 0.18, ease: 'easeOut' }} />
      </svg>
    </motion.div>
  );
}

// ---------------------------------------------------------------- agent chips
/** One chip per AI agent that did something: "Stock updated", "Khata +₹150". Pop in one after another. */
export function AgentChips({ items, delay = 0 }) {
  return (
    <div className="flex flex-wrap gap-2">
      {items.filter(Boolean).map((a, i) => (
        <motion.span key={a.text} initial={{ opacity: 0, scale: 0.8, y: 6 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ ...SPRING_BOUNCY, delay: delay + i * 0.12 }}
          className="inline-flex items-center gap-1.5 rounded-full bg-pr-soft py-1.5 pl-1.5 pr-3 text-[13px] font-semibold text-pr-ink">
          <span className="grid h-6 w-6 place-items-center rounded-full bg-pr text-white"><Icon name={a.icon || 'Sparkles'} size={13} /></span>{a.text}
        </motion.span>
      ))}
    </div>
  );
}
