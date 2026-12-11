'use client';
// A phone that is not linked to this shop yet types the shop's 4-digit code, the same way people type a UPI PIN:
// four boxes and a big number pad, nothing else to fill in.
import { useState } from 'react';
import { motion } from 'framer-motion';
import { Icon } from '@/components/ui/Icon';
import { useT } from '@/lib/i18n';
import { api, deviceId, saveShopKey, vibrate } from '@/lib/client';

export function JoinShop({ slug, shops = [], onJoined, onSwitch, onBack }) {
  const { t, pick } = useT();
  const [code, setCode] = useState('');
  const [err, setErr] = useState(null);
  const [busy, setBusy] = useState(false);
  const [other, setOther] = useState(false);
  const shop = shops.find((s) => s.slug === slug || s.id === slug);

  const send = async (c) => {
    setBusy(true); setErr(null);
    try {
      const r = await api(`shop/${slug}/claim`, { method: 'POST', body: { code: c, device: deviceId() } });
      saveShopKey(r); vibrate?.(30); onJoined(r);
    } catch (e) {
      setErr(e.code === 'wrong_code' ? t('jn_wrong') : e.code === 'locked' ? t('jn_locked') : e.message); setCode(''); vibrate?.([40, 60, 40]);
    } finally { setBusy(false); }
  };
  const press = (k) => {
    if (busy) return;
    if (k === 'back') { setCode((c) => c.slice(0, -1)); return; }
    const c = (code + k).slice(0, 4);
    setCode(c); setErr(null);
    if (c.length === 4) send(c);
  };

  return (
    <main className="mx-auto flex min-h-[100dvh] max-w-md flex-col bg-d-bg px-6 pb-[max(20px,env(safe-area-inset-bottom))] pt-10 text-fg">
      <div className="flex items-center gap-3">
        {onBack && <button onClick={onBack} aria-label="Back" className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-d-1 shadow-e1 active:bg-d-2"><Icon name="ArrowLeft" size={20} /></button>}
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-[16px] bg-pr text-[19px] font-bold text-white">{(pick(shop?.name, shop?.name_kn) || 'ಸೇ').slice(0, 1)}</span>
        <div className="min-w-0">
          <div className="truncate text-[18px] font-bold">{shop ? pick(shop.name, shop.name_kn) : slug}</div>
          {shop?.village && <div className="truncate text-[13px] text-fg-3">{shop.village}</div>}
        </div>
      </div>

      <h1 className="mt-10 text-[26px] font-bold leading-tight">{t('jn_title')}</h1>
      <p className="mt-2 text-[14.5px] leading-snug text-fg-2">{t('jn_sub')}</p>

      <motion.div className="mt-8 flex justify-center gap-3" animate={err ? { x: [0, -10, 10, -6, 6, 0] } : {}} transition={{ duration: 0.4 }}>
        {[0, 1, 2, 3].map((i) => (
          <span key={i} className={`grid h-16 w-14 place-items-center rounded-2xl text-[28px] font-bold ring-2 transition ${i < code.length ? 'bg-d-1 ring-pr' : i === code.length ? 'bg-d-1 ring-fg/30' : 'bg-d-1 ring-black/[.06]'}`}>
            {i < code.length ? '●' : ''}
          </span>
        ))}
      </motion.div>
      <div className="mt-3 h-6 text-center text-[14px] font-semibold text-hot">{busy ? <Icon name="Loader2" size={18} className="mx-auto animate-spin text-fg-3" /> : err}</div>

      <div className="mt-auto grid grid-cols-3 gap-2.5">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'other', '0', 'back'].map((k) => (
          k === 'other' ? (
            <button key={k} onClick={() => setOther(true)} className="h-16 rounded-2xl text-[13.5px] font-semibold text-fg-2 active:bg-d-2">{t('jn_other')}</button>
          ) : (
            <button key={k} onClick={() => press(k)} aria-label={k === 'back' ? 'Delete' : k}
              className={`grid h-16 place-items-center rounded-2xl text-[26px] font-semibold active:scale-95 ${k === 'back' ? 'active:bg-d-2' : 'bg-d-1 shadow-e1 active:bg-d-2'}`}>
              {k === 'back' ? <Icon name="Delete" size={24} /> : k}
            </button>
          )
        ))}
      </div>

      {other && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/30" onClick={() => setOther(false)}>
          <div className="mx-auto max-h-[70vh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-d-1 p-5" onClick={(e) => e.stopPropagation()}>
            <div className="kick">{t('switch_shop')}</div>
            <div className="mt-2 flex flex-col gap-1">
              {shops.map((s) => (
                <button key={s.id} onClick={() => { setOther(false); setCode(''); setErr(null); onSwitch(s.slug); }}
                  className="flex items-center justify-between rounded-2xl px-3 py-3 text-left text-[15px] active:bg-d-2">
                  <span className="truncate">{pick(s.name, s.name_kn)}</span><Icon name="ChevronRight" size={17} className="text-fg-3" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
