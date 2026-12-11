'use client';
import { motion, AnimatePresence } from 'framer-motion';

export function PhoneShell({ children, className = '' }) {
  return (
    <div className={`ld-paper relative mx-auto flex min-h-[100dvh] w-full max-w-[430px] flex-col overflow-hidden ${className}`}>
      {children}
    </div>
  );
}

export function Logo({ small = false }) {
  return (
    <div className={`inline-flex items-center gap-2 rounded-xl bg-ld-turmeric ld-board-sm ${small ? 'px-2.5 py-1' : 'px-3.5 py-1.5'}`}>
      <span className={`font-display font-extrabold leading-none text-ld-ink ${small ? 'text-lg' : 'text-2xl'}`}>ಲಾಸ್ಟ್‌ದುಕಾನ್</span>
      {!small && <span className="mt-0.5 text-[11px] font-semibold uppercase tracking-wider text-ld-ink/70">LastDukan</span>}
    </div>
  );
}

// Two-line label: Kannada first and big, English small underneath.
export function Bi({ kn, en, knClass = '', enClass = '' }) {
  return (
    <span className="flex flex-col leading-tight">
      <span className={`font-display font-bold ${knClass}`}>{kn}</span>
      {en && <span className={`text-[12px] font-medium opacity-70 ${enClass}`}>{en}</span>}
    </span>
  );
}

export function Toast({ show, children, tone = 'leaf' }) {
  const bg = tone === 'leaf' ? 'bg-ld-leaf text-white' : tone === 'kumkum' ? 'bg-ld-kumkum text-white' : 'bg-ld-turmeric text-ld-ink';
  return (
    <AnimatePresence>
      {show && (
        <motion.div
          initial={{ y: -80, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -80, opacity: 0 }}
          transition={{ type: 'spring', stiffness: 380, damping: 28 }}
          className={`absolute left-3 right-3 top-3 z-50 rounded-2xl px-4 py-3 ld-board-sm ${bg}`}
        >
          {children}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function useEmbed() {
  if (typeof window === 'undefined') return false;
  return new URLSearchParams(window.location.search).has('embed');
}
