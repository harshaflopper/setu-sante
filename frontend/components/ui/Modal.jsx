'use client';
import { AnimatePresence, motion } from 'framer-motion';
import { useEffect } from 'react';
import { Icon } from './Icon';

/** Bottom sheet on phones, centred dialog on wide screens. Premium dark everywhere (the `dark` prop is kept for old callers). */
export function Modal({ open, onClose, title, children, wide = false, dark = false }) {
  useEffect(() => {
    if (!open) return;
    const k = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[70] flex items-end justify-center sm:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/40" onClick={onClose} />
          <motion.div
            initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }}
            transition={{ type: 'spring', damping: 28, stiffness: 320 }}
            className={`relative max-h-[92dvh] w-full overflow-y-auto rounded-t-3xl sm:rounded-3xl ${wide ? 'sm:max-w-2xl' : 'sm:max-w-md'} bg-d-1 text-fg ring-1 ring-black/[.06] pb-[env(safe-area-inset-bottom)] thin-scroll`}>
            <div className="sticky top-0 z-10 flex items-center justify-between gap-3 bg-inherit px-5 pt-4 pb-2">
              <div className="absolute left-1/2 top-2 mx-auto h-1 w-10 -translate-x-1/2 rounded-full bg-d-4 sm:hidden" />
              <h3 className="pt-2 text-lg font-semibold leading-tight">{title}</h3>
              <button onClick={onClose} className="mt-1 grid h-9 w-9 place-items-center rounded-full bg-d-2 text-fg-2" aria-label="close">
                <Icon name="X" size={18} />
              </button>
            </div>
            <div className="px-5 pb-5">{children}</div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
