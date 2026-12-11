'use client';
import { useEffect, useState } from 'react';
import { motion } from 'framer-motion';
import { Icon } from './Icon';

/** AI progress: steps tick through while the request runs; optional image being "scanned". */
export function Thinking({ steps, image, dark = false }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setI((x) => Math.min(x + 1, steps.length - 1)), 1400);
    return () => clearInterval(id);
  }, [steps.length]);
  return (
    <div className={`flex flex-col items-center gap-6 ${dark ? 'text-d-bg' : 'text-fg'}`}>
      {image && (
        <div className={`relative w-56 overflow-hidden rounded-[22px] ${dark ? 'ring-1 ring-white/15' : 'shadow-e2'}`}>
          <img src={image} alt="" className="block w-full max-h-72 object-cover" />
          <motion.div className="absolute inset-x-0 h-20 bg-black/[.06]"
            initial={{ top: '-20%' }} animate={{ top: ['-20%', '100%'] }} transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }} />
          <motion.div className="absolute inset-x-0 h-[2px] bg-pr shadow-[0_0_0_1px_rgba(255,255,255,.7)]"
            initial={{ top: '0%' }} animate={{ top: ['0%', '100%'] }} transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }} />
        </div>
      )}
      <div className="flex flex-col gap-2.5 w-64">
        {steps.map((s, k) => (
          <motion.div key={k} initial={{ opacity: 0, x: -8 }} animate={{ opacity: k <= i ? 1 : 0.35, x: 0 }} transition={{ delay: k * 0.08 }}
            className="flex items-center gap-3">
            <div className={`grid h-6 w-6 place-items-center rounded-full ${k < i ? (dark ? 'bg-d-bg text-fg' : 'bg-pr text-white') : k === i ? (dark ? 'bg-white/15' : 'bg-pr-soft') : (dark ? 'bg-white/[.07]' : 'bg-d-2')}`}>
              {k < i ? <Icon name="Check" size={14} /> : k === i ? <span className={`h-2 w-2 animate-pulse rounded-full ${dark ? 'bg-d-bg' : 'bg-fg'}`} /> : null}
            </div>
            <span className="text-[16px] font-semibold">{s}</span>
          </motion.div>
        ))}
      </div>
    </div>
  );
}
