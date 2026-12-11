'use client';
import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Icon, ItemIcon } from '@/components/ui/Icon';
import { CountUp, SPRING } from '@/components/ui/kit';
import { useT } from '@/lib/i18n';
import { rupee } from '@/lib/client';
import { fmtQty, UNIT_KN } from '@/lib/units';
import { Stepper, stepFor } from './bits';

const unsure = (l) => l.confidence < 0.6 || !l.item_id;
const QUICK = { kg: [0.5, 1, 2, 5], l: [0.5, 1, 2, 5], g: [250, 500, 1000, 2000], ml: [250, 500, 1000], m: [1, 5, 10, 20], ft: [1, 5, 10, 20] };

/**
 * The bill, as a bill: a big total on top, then the lines the way they read on paper ("2 kg × ₹46").
 * Nothing to fill in. A line opens for fixing only when the shopkeeper taps it; lines the AI was unsure of are marked.
 */
export function BillReview({ mode, image, voice, supplier, lines, setLines, totals, pay, setPay, cust, setCust, shop, busy, onCommit, onClose, onAddVoice }) {
  const { t, pick, lang } = useT();
  const stockin = mode === 'stockin';
  const [open, setOpen] = useState(-1);
  const unitL = (u) => (lang === 'kn' ? UNIT_KN[u] || u : u);
  // "2 kg", "500 g", in the reader's language (fmtQty needs the unit code to convert g -> kg)
  const qtyL = (q, u) => { const x = fmtQty(q, u); if (lang !== 'kn') return x; const k = x.lastIndexOf(' '); return x.slice(0, k + 1) + (UNIT_KN[x.slice(k + 1)] || x.slice(k + 1)); };
  const setLine = (i, patch) => setLines((ls) => ls.map((l, k) => (k === i ? { ...l, ...patch, confidence: 1 } : l)));
  const nUnsure = lines.filter(unsure).length;
  const rateText = (l) => {
    if (l.rate === '' || l.rate == null) return null;
    const r = Number(l.rate);
    if (l.unit === 'g') return `₹${Math.round(r * 1000)}/${unitL('kg')}`;
    if (l.unit === 'ml') return `₹${Math.round(r * 1000)}/${unitL('l')}`;
    return `₹${Math.round(r * 100) / 100}/${unitL(l.unit)}`;
  };

  return (
    <>
      <div className="flex items-center gap-3 px-4 pb-3 pt-[max(48px,calc(env(safe-area-inset-top)+40px))]">
        <button onClick={onClose} aria-label={t('cancel')} className="grid h-11 w-11 place-items-center rounded-full bg-d-1 ring-1 ring-black/[.06]"><Icon name="X" size={19} /></button>
        <div className="min-w-0 flex-1">
          <div className="text-[19px] font-bold leading-tight">{stockin ? t('stock_in') : t('bl_bill')}</div>
          <div className="truncate text-[12.5px] text-fg-3">{stockin ? (supplier || t('bl_from_photo')) : image ? t('bl_from_chit') : t('bl_from_voice')}</div>
        </div>
        {image && (
          <button onClick={() => window.open(image)} className="relative h-12 w-12 shrink-0 overflow-hidden rounded-xl ring-1 ring-black/[.08]">
            <img src={image} alt="" className="h-full w-full object-cover" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto px-4 pb-4 thin-scroll">
        {voice?.transcript && (
          <div className="mb-3 flex items-start gap-2 rounded-[18px] bg-d-2 px-3.5 py-2.5 text-[13.5px] text-fg-2">
            <Icon name="Mic" size={14} className="mt-0.5 shrink-0" /><span>“{voice.transcript}”</span>
          </div>
        )}

        {/* total, big, and how it was paid */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={SPRING} className="rounded-[28px] bg-d-1 ring-1 ring-black/[.05] shadow-e1 p-5 text-fg">
          <div className="flex items-baseline justify-between text-[13px] text-fg-3">
            <span className="font-semibold">{t('total')}</span>
            <span>{t('bl_n_items', { n: lines.length })}</span>
          </div>
          <div className="num mt-1 text-[52px] font-bold leading-none tracking-tight">₹<CountUp value={totals.total} duration={0.5} format={(v) => v.toLocaleString('en-IN', { maximumFractionDigits: 0 })} /></div>
          {!stockin && (
            <>
              <div className="mt-4 grid grid-cols-3 rounded-full bg-d-2 p-1">
                {[['cash', 'Banknote', t('pay_cash')], ['upi', 'QrCode', t('pay_upi')], ['khata', 'BookUser', t('bl_khata')]].map(([k, ic, lb]) => (
                  <button key={k} onClick={() => setPay(k)} className={`relative flex h-11 items-center justify-center gap-1.5 rounded-full text-[14px] font-semibold transition-colors ${pay === k ? 'text-fg' : 'text-fg-3'}`}>
                    {pay === k && <motion.span layoutId="paypill" className="absolute inset-0 rounded-full bg-pr" transition={{ type: 'spring', stiffness: 420, damping: 32 }} />}
                    <Icon name={ic} size={16} className="relative" /><span className="relative">{lb}</span>
                  </button>
                ))}
              </div>
              <AnimatePresence initial={false}>
                {(pay === 'khata' || cust) && (
                  <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                    <div className="mt-3 flex items-center gap-2 rounded-full bg-d-2 pl-4 pr-1.5">
                      <Icon name="User" size={16} className="shrink-0 text-fg-3" />
                      <input value={cust} onChange={(e) => setCust(e.target.value)} placeholder={t('customer')}
                        className="h-12 min-w-0 flex-1 bg-transparent text-[15px] font-semibold text-fg outline-none placeholder:text-fg-3" />
                      {pay === 'khata' && !cust.trim() && <span className="shrink-0 rounded-full bg-hot px-2.5 py-1 text-[11.5px] font-bold text-white">{t('bl_need_name')}</span>}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
              {shop.gst_mode === 'regular' && (
                <div className="mt-3 flex justify-between border-t border-black/[.07] pt-3 text-[12.5px] text-fg-3">
                  <span>Taxable {rupee(totals.taxable, true)}</span><span>CGST {rupee(totals.cgst, true)}</span><span>SGST {rupee(totals.sgst, true)}</span>
                </div>
              )}
            </>
          )}
        </motion.div>

        {nUnsure > 0 && (
          <div className="mt-3 flex items-center gap-2.5 rounded-[18px] bg-hot-soft px-3.5 py-2.5 text-[13.5px] font-semibold text-hot">
            <Icon name="Eye" size={16} className="shrink-0" />{t('bl_unsure', { n: nUnsure })}
          </div>
        )}

        {/* the lines */}
        <div className="mt-4 px-1 text-[12.5px] font-medium text-fg-3">{t('bl_tap_line')}</div>
        <div className="mt-1.5 rounded-[24px] bg-d-1 px-3.5 ring-1 ring-black/[.05]">
          <AnimatePresence initial={false}>
            {lines.map((l, i) => {
              const u = unsure(l), isOpen = open === i, rt = rateText(l);
              return (
                <motion.div key={l._k || i} layout="position" initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, height: 0 }}
                  className="border-b border-black/[.05] last:border-0">
                  <button onClick={() => setOpen(isOpen ? -1 : i)} className="flex w-full items-center gap-3 py-3 text-left">
                    <span className="relative grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-d-2">
                      <ItemIcon icon={l.icon || 'Package'} size={42} />
                      {u && <span className="absolute -right-1 -top-1 grid h-5 w-5 place-items-center rounded-full bg-hot text-[11px] font-bold text-white ring-2 ring-d-1">!</span>}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2">
                        <span className="truncate text-[16px] font-semibold leading-tight">{pick(l.name, l.name_kn) || l.text}</span>
                        {u && <span className="shrink-0 rounded-full bg-hot-soft px-2 py-0.5 text-[11px] font-bold text-hot">{l.item_id ? t('bl_check') : t('not_in_catalogue')}</span>}
                      </span>
                      <span className="mt-0.5 block truncate text-[13px] text-fg-3">
                        <span className="num font-medium text-fg-2">{qtyL(l.qty, l.unit)}</span>{rt ? ` × ${rt}` : ''}
                        {l.text && <span className="italic"> · “{l.text}”</span>}
                      </span>
                    </span>
                    <span className="num shrink-0 text-[17px] font-bold">{stockin && !rt ? '' : rupee(totals.lines[i]?.amount)}</span>
                  </button>
                  <AnimatePresence initial={false}>
                    {isOpen && (
                      <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} transition={{ duration: 0.22 }} className="overflow-hidden">
                        <div className="mb-3 rounded-[20px] bg-d-2 p-3">
                          <div className="flex items-center justify-between gap-2">
                            <Stepper big value={l.qty} onChange={(v) => setLine(i, { qty: v })} step={stepFor(l.unit)} unit={unitL(l.unit)} />
                          </div>
                          <div className="mt-3 flex flex-wrap gap-1.5">
                            {(QUICK[l.unit] || [1, 2, 3, 5, 10]).map((q) => (
                              <button key={q} onClick={() => setLine(i, { qty: q })}
                                className={`h-9 rounded-full px-3.5 text-[13.5px] font-semibold ring-1 transition ${Number(l.qty) === q ? 'bg-pr text-white ring-pr' : 'bg-d-1 text-fg ring-black/[.06]'}`}>
                                {qtyL(q, l.unit)}
                              </button>
                            ))}
                          </div>
                          <div className="mt-3 flex items-center justify-between gap-2">
                            <RateInput key={`${i}-${l.item_id}-${l.unit}`} rate={l.rate} unit={l.unit} onChange={(r) => setLine(i, { rate: r })} label={t('bl_rate')} />
                            <span className={`text-right text-[12.5px] font-medium ${l.in_stock != null && Number(l.in_stock) <= 0 ? 'text-hot' : 'text-fg-3'}`}>
                              {l.in_stock != null && !stockin ? `${t('t_stock')}: ${qtyL(l.in_stock, l.stock_unit)}` : ''}
                            </span>
                          </div>
                          <div className="mt-3 grid grid-cols-2 gap-2">
                            <button onClick={() => { setLines((ls) => ls.filter((_, k) => k !== i)); setOpen(-1); }} className="dbtn h-11 bg-d-1 text-[14px] text-hot ring-1 ring-black/[.06]"><Icon name="Trash2" size={16} />{t('bl_remove')}</button>
                            <button onClick={() => { setLine(i, {}); setOpen(-1); }} className="dbtn h-11 bg-pr text-[14px] text-white"><Icon name="Check" size={16} />{t('ok')}</button>
                          </div>
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              );
            })}
          </AnimatePresence>
          <button onClick={onAddVoice} className="flex w-full items-center gap-3 py-3.5 text-left text-fg-2">
            <span className="grid h-12 w-12 place-items-center rounded-2xl border-2 border-dashed border-d-4"><Icon name="Mic" size={19} /></span>
            <span className="text-[15px] font-semibold">{t('bl_say_more')}</span>
          </button>
        </div>
      </div>

      <div className="border-t border-black/[.05] bg-d-bg px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3">
        <motion.button whileTap={{ scale: 0.98 }} onClick={onCommit} disabled={busy || !lines.length} className="dbtn-white h-16 w-full !justify-between px-6 text-[18px]">
          <span className="flex items-center gap-2.5">
            {busy ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-white border-t-transparent" /> : <Icon name={stockin ? 'PackagePlus' : 'Check'} size={21} strokeWidth={2.6} />}
            {stockin ? t('add_to_stock') : t('make_bill')}
          </span>
          {!stockin && <span className="num">{rupee(totals.total)}</span>}
        </motion.button>
      </div>
    </>
  );
}

/** Rate box. Loose items (g / ml) are priced per kg / l, the way a shopkeeper thinks, and stored per g / ml. */
function RateInput({ rate, unit, onChange, label }) {
  const mul = unit === 'g' || unit === 'ml' ? 1000 : 1;
  const [v, setV] = useState(rate === '' || rate == null ? '' : String(Math.round(Number(rate) * mul * 100) / 100));
  return (
    <label className="flex h-11 items-center gap-1 rounded-2xl bg-d-1 px-3 text-[14px] text-fg-3 ring-1 ring-black/[.06]">
      {label && <span className="mr-1 text-[12.5px] font-medium">{label}</span>}₹<input inputMode="decimal" value={v} onChange={(e) => { const x = e.target.value.replace(/[^0-9.]/g, ''); setV(x); onChange(x === '' ? '' : Number(x) / mul); }}
        className="w-14 bg-transparent text-right text-[17px] font-semibold text-fg outline-none" />
      {mul > 1 && <span>/{unit === 'g' ? 'kg' : 'l'}</span>}
    </label>
  );
}
