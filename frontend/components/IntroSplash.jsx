'use client';
// Two-second opening when the app is opened: the Setu Santhe logo is revealed left to right, the way the woman walks
// across the bridge to the shop, then the Kannada name and line fade in, and the splash lifts away.
// Once per browser session, so moving between pages never shows it again.
import { useEffect, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';

const SHOW_MS = 2000;

export function IntroSplash() {
  const [on, setOn] = useState(false);
  const still = useReducedMotion();
  useEffect(() => {
    try { if (sessionStorage.getItem('ss_splash')) return; sessionStorage.setItem('ss_splash', '1'); } catch {}
    setOn(true);
    const id = setTimeout(() => setOn(false), SHOW_MS);
    return () => clearTimeout(id);
  }, []);

  return (
    <AnimatePresence>
      {on && (
        <motion.div key="splash" className="fixed inset-0 z-[200] grid place-items-center bg-[#FDF7EF]"
          initial={{ opacity: 1 }} exit={{ opacity: 0, scale: 1.04 }} transition={{ duration: 0.35, ease: 'easeOut' }}
          onClick={() => setOn(false)}>
          <div className="flex w-[78vw] max-w-[360px] flex-col items-center">
            {/* the logo, wiped in from left to right like walking across the bridge */}
            <motion.img src="/brand/logo.webp" alt="Setu Santhe" draggable={false} className="w-full select-none"
              initial={still ? { opacity: 0 } : { clipPath: 'inset(0 100% 0 0)', y: 8 }}
              animate={still ? { opacity: 1 } : { clipPath: 'inset(0 0% 0 0)', y: 0 }}
              transition={{ duration: 1.0, ease: [0.22, 1, 0.36, 1] }} />
            <motion.div className="mt-3 text-center" initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9, duration: 0.45 }}>
              <div className="font-serifkn text-[22px] font-bold text-[#7A3410]">ಸೇತು ಸಂತೆ</div>
              <div className="mt-1 text-[13px] font-medium text-[#9A5A33]">ಅಂಗಡಿ ಮತ್ತು ಗ್ರಾಹಕರ ನಡುವಿನ ಸೇತುವೆ</div>
            </motion.div>
            {/* a thin line filling over the two seconds */}
            <div className="mt-6 h-[3px] w-24 overflow-hidden rounded-full bg-[#EBD9C6]">
              <motion.div className="h-full rounded-full bg-[#C8611E]" initial={{ width: '0%' }} animate={{ width: '100%' }} transition={{ duration: SHOW_MS / 1000 - 0.2, ease: 'linear' }} />
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
