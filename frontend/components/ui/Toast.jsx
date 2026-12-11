'use client';
import { createContext, useCallback, useContext, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Icon } from './Icon';

const Ctx = createContext(() => {});
export const useToast = () => useContext(Ctx);

export function ToastProvider({ children }) {
  const [items, setItems] = useState([]);
  const push = useCallback((t) => {
    const id = Math.random().toString(36).slice(2);
    const item = typeof t === 'string' ? { title: t } : t;
    setItems((s) => [...s.slice(-2), { id, ...item }]);
    setTimeout(() => setItems((s) => s.filter((x) => x.id !== id)), item.ms || 4200);
  }, []);
  return (
    <Ctx.Provider value={push}>
      {children}
      <div className="pointer-events-none fixed inset-x-0 top-0 z-[90] flex flex-col items-center gap-2 p-3 pt-[max(12px,env(safe-area-inset-top))]">
        <AnimatePresence>
          {items.map((t) => (
            <motion.div key={t.id} layout initial={{ y: -40, opacity: 0, scale: 0.95 }} animate={{ y: 0, opacity: 1, scale: 1 }}
              exit={{ y: -30, opacity: 0, scale: 0.95 }} transition={{ type: 'spring', damping: 22, stiffness: 300 }}
              onClick={() => { t.onClick?.(); setItems((s) => s.filter((x) => x.id !== t.id)); }}
              className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-[22px] bg-d-1 px-4 py-3 text-fg shadow-e3">
              <div className={`mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full ${t.tone === 'bad' ? 'bg-hot text-white' : 'bg-fg text-d-bg'}`}>
                <Icon name={t.icon || (t.tone === 'bad' ? 'TriangleAlert' : 'Check')} size={16} />
              </div>
              <div className="min-w-0">
                <div className="font-semibold leading-snug">{t.title}</div>
                {t.body && <div className="mt-0.5 text-sm leading-snug text-fg-2">{t.body}</div>}
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>
    </Ctx.Provider>
  );
}
