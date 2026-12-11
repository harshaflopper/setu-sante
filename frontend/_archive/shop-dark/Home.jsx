'use client';
import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n';
import { ago, api, rupee, vibrate } from '@/lib/client';
import { fmtQty } from '@/lib/units';
import { CountUp, Stepper, stepFor } from './bits';

export function Home({ shop, data, live, onRefresh, onBill, onOpenTab }) {
  const { t, pick } = useT();
  const toast = useToast();
  const [restock, setRestock] = useState(null); // demand row
  const [qty, setQty] = useState(10);
  const [busy, setBusy] = useState(false);
  const [told, setTold] = useState(null);
  const [fix, setFix] = useState(null); // flag row

  if (!data) return <div className="flex flex-col gap-3 p-4">{[180, 120, 220].map((h, i) => <div key={i} className="skeleton rounded-3xl" style={{ height: h }} />)}</div>;
  const { today, demand, flags, reservations, sales } = data;
  const week = today.week || [];
  const maxDay = Math.max(1, ...week.map((d) => Number(d.total)));
  const wanted = demand.filter((d) => Number(d.not_found) > 0 || Number(d.asks) > 0 || !(Number(d.have_qty) > 0)).slice(0, 5);

  async function doRestock() {
    setBusy(true);
    try {
      const r = await api('stock', { method: 'POST', body: { shop_id: shop.id, action: 'restock', item_id: restock.item_id, qty: Number(qty) } });
      setRestock(null); vibrate([20, 50, 20]);
      setTold({ n: r.notified, item: pick(restock.name, restock.name_kn) });
      setTimeout(() => setTold(null), 4200);
      onRefresh();
    } catch (e) { toast({ title: t('error'), body: e.message, tone: 'bad' }); } finally { setBusy(false); }
  }
  async function answer(r, status) {
    try { await api(`reservations/${r.id}`, { method: 'PATCH', body: { status } }); vibrate(); onRefresh(); }
    catch (e) { toast({ title: t('error'), body: e.message, tone: 'bad' }); }
  }
  async function setStock(item_id, q) {
    try { await api('stock', { method: 'POST', body: { shop_id: shop.id, action: 'set', item_id, qty: Number(q), source: 'manual' } }); setFix(null); onRefresh(); }
    catch (e) { toast({ title: t('error'), body: e.message, tone: 'bad' }); }
  }

  const h = new Date().getHours();
  return (
    <div className="flex flex-col gap-4 p-4 pb-28">
      {/* ---------- sales hero */}
      <div className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-800 via-brand-700 to-brand-600 p-5 text-white shadow-lift">
        <div className="pointer-events-none absolute -right-10 -top-16 h-48 w-48 rounded-full bg-white/10 blur-2xl" />
        <div className="text-[13px] font-medium text-white/70">{t(h < 12 ? 'greeting_m' : h < 17 ? 'greeting_a' : 'greeting_e')}, {shop.owner_name || ''}</div>
        <div className="mt-3 text-[13px] font-semibold uppercase tracking-wider text-white/70">{t('sales_today')}</div>
        <div className="mt-1 flex items-end justify-between">
          <CountUp value={today.sales_total} className="text-[42px] font-extrabold leading-none" />
          <div className="mb-1 rounded-full bg-white/15 px-3 py-1 text-[13px] font-semibold">{t('bills_n', { n: today.bills })}</div>
        </div>
        <div className="mt-3 flex gap-2 text-[12px]">
          {['cash', 'upi', 'khata'].map((m) => (
            <span key={m} className="rounded-full bg-white/10 px-2.5 py-1">{t(m === 'cash' ? 'pay_cash' : m === 'upi' ? 'pay_upi' : 't_khata')} {rupee(today.by_mode?.[m] || 0)}</span>
          ))}
        </div>
        <div className="mt-4 flex h-16 items-end gap-1.5">
          {week.map((d, i) => (
            <div key={d.day} className="flex flex-1 flex-col items-center gap-1">
              <motion.div initial={{ height: 0 }} animate={{ height: `${Math.max(6, (Number(d.total) / maxDay) * 52)}px` }} transition={{ delay: 0.1 + i * 0.05, type: 'spring', damping: 18 }}
                className={`w-full rounded-md ${i === week.length - 1 ? 'bg-white' : 'bg-white/30'}`} />
              <span className="text-[10px] text-white/60">{new Date(d.day).toLocaleDateString('en-IN', { weekday: 'narrow' })}</span>
            </div>
          ))}
        </div>
      </div>

      {/* ---------- live around */}
      <AnimatePresence initial={false}>
        {live.length > 0 && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="rounded-2xl bg-white p-4 shadow-card">
            <div className="mb-2 flex items-center gap-2 text-[12px] font-bold uppercase tracking-wider text-ink-500"><span className="h-2 w-2 animate-pulse rounded-full bg-bad" />{t('live_around')}</div>
            {live.slice(0, 3).map((l) => (
              <motion.div key={l.id} layout initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} className="flex items-center gap-2.5 py-1.5 text-[14px]">
                <span className={`grid h-7 w-7 place-items-center rounded-full ${l.have ? 'bg-ok-soft text-ok' : 'bg-warn-soft text-warn'}`}><Icon name={l.have ? 'Check' : 'CircleAlert'} size={14} /></span>
                <span className="flex-1 font-medium">{t(l.have ? 'search_hits_you' : 'search_miss_you', { item: l.q })}</span>
                <span className="text-[11px] text-ink-400">{ago(l.at, t)}</span>
              </motion.div>
            ))}
          </motion.div>
        )}
      </AnimatePresence>

      {/* ---------- keep-it requests */}
      {reservations.length > 0 && (
        <div className="rounded-2xl bg-white p-4 shadow-card">
          <div className="mb-3 flex items-center gap-2 font-bold"><Icon name="Hand" size={18} className="text-brand-600" />{t('keep_requests')}<span className="rounded-full bg-bad px-2 text-[12px] text-white">{reservations.filter((r) => r.status === 'pending').length || ''}</span></div>
          <div className="flex flex-col gap-2.5">
            {reservations.map((r) => (
              <motion.div key={r.id} layout initial={{ scale: 0.96, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className={`rounded-xl p-3 ring-1 ${r.status === 'pending' ? 'bg-brand-50/60 ring-brand-200' : 'ring-ink-200'}`}>
                <div className="flex items-center gap-3">
                  <div className="grid h-10 w-10 place-items-center rounded-xl bg-white text-brand-700 shadow-sm"><Icon name={r.item?.icon} size={18} /></div>
                  <div className="min-w-0 flex-1">
                    <div className="font-bold">{pick(r.item?.name, r.item?.name_kn)} · {fmtQty(r.qty, r.item?.unit)}</div>
                    <div className="text-[12.5px] text-ink-500">{r.customer_name || '—'} · {ago(r.created_at, t)}</div>
                  </div>
                </div>
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  {r.status === 'pending' ? (<>
                    <button onClick={() => answer(r, 'declined')} className="btn-white !h-10 text-sm">{t('decline')}</button>
                    <button onClick={() => answer(r, 'accepted')} className="btn-primary !h-10 text-sm"><Icon name="Check" size={16} />{t('accept')}</button>
                  </>) : (<>
                    <span className="grid place-items-center rounded-xl bg-ok-soft text-[13px] font-bold text-ok">{t('res_accepted')}</span>
                    <button onClick={() => answer(r, 'collected')} className="btn-white !h-10 text-sm">{t('collected')}</button>
                  </>)}
                </div>
              </motion.div>
            ))}
          </div>
        </div>
      )}

      {/* ---------- demand: what people nearby want */}
      {wanted.length > 0 && (
        <div className="rounded-2xl bg-white p-4 shadow-card">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2 font-bold"><Icon name="TrendingUp" size={18} className="text-warn" />{t('wanted_nearby')}</div>
            <button onClick={() => onOpenTab('demand')} className="text-[13px] font-semibold text-brand-700">{t('demand_radar')} →</button>
          </div>
          <div className="mt-1 text-[12.5px] text-ink-500">{t('lost_sale')}</div>
          <div className="mt-3 flex flex-col gap-2.5">
            {wanted.map((d, i) => {
              const have = Number(d.have_qty) > 0;
              return (
                <motion.div key={d.item_id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.06 }} className="flex items-center gap-3 rounded-xl bg-ink-50 p-3">
                  <div className={`grid h-11 w-11 shrink-0 place-items-center rounded-xl ${have ? 'bg-brand-100 text-brand-700' : 'bg-warn text-white'}`}><Icon name={d.icon} size={20} /></div>
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-bold">{pick(d.name, d.name_kn)}</div>
                    <div className="flex flex-wrap gap-x-2 text-[12px] text-ink-500">
                      <span>{t('searched_n', { n: d.searches })}</span>
                      {Number(d.asks) > 0 && <span className="font-semibold text-warn">{t('waiting_n', { n: d.asks })}</span>}
                      <span className={have ? 'text-ok' : 'text-bad'}>{have ? t('you_have', { q: fmtQty(d.have_qty, d.unit) }) : t('you_dont')}</span>
                    </div>
                  </div>
                  {!have && <button onClick={() => { setRestock(d); setQty(stepFor(d.unit) >= 1 ? 10 : 5); }} className="btn h-10 shrink-0 bg-ink-900 px-3 text-[13px] text-white">{t('stock_it')}</button>}
                </motion.div>
              );
            })}
          </div>
        </div>
      )}

      {/* ---------- stock check flags */}
      {flags.length > 0 && (
        <div className="rounded-2xl bg-white p-4 shadow-card">
          <div className="flex items-center gap-2 font-bold"><Icon name="ShieldAlert" size={18} className="text-warn" />{t('stock_check')}</div>
          <div className="mt-3 flex flex-col gap-2.5">
            {flags.slice(0, 4).map((f) => (
              <div key={f.item_id + f.kind} className="rounded-xl bg-warn-soft/50 p-3 ring-1 ring-warn/20">
                <div className="font-bold">{pick(f.name, f.name_kn)} <span className="ml-1 text-[12px] font-semibold text-ink-500">{fmtQty(f.qty, f.unit || '')}</span></div>
                <div className="mt-0.5 text-[13px] text-ink-700">{t(`flag_${f.kind}`)}</div>
                <div className="mt-2.5 grid grid-cols-2 gap-2">
                  <button onClick={() => setStock(f.item_id, 0)} className="btn-white !h-10 text-sm">{t('finished')}</button>
                  <button onClick={() => (f.kind === 'stale' ? setStock(f.item_id, f.qty) : (setFix(f), setQty(10)))} className="btn-primary !h-10 text-sm">{t('yes_have')}</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* ---------- recent bills */}
      <div className="rounded-2xl bg-white p-4 shadow-card">
        <div className="mb-2 font-bold">{t('recent_bills')}</div>
        {sales.length === 0 && <div className="py-6 text-center text-ink-400">{t('no_updates')}</div>}
        {sales.map((s) => (
          <div key={s.id} className="flex items-center gap-3 border-b border-ink-100 py-2.5 last:border-0">
            <div className={`grid h-9 w-9 place-items-center rounded-full ${s.source === 'chit' ? 'bg-brand-50 text-brand-700' : s.source === 'voice' ? 'bg-violet-50 text-violet-700' : 'bg-ink-100 text-ink-600'}`}>
              <Icon name={s.source === 'chit' ? 'ScanLine' : s.source === 'voice' ? 'Mic' : 'Receipt'} size={16} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[14px] font-semibold">#{s.bill_no}{s.customer_name ? ` · ${s.customer_name}` : ''}</div>
              <div className="text-[12px] text-ink-500">{ago(s.created_at, t)} · {t(s.payment_mode === 'cash' ? 'pay_cash' : s.payment_mode === 'upi' ? 'pay_upi' : 't_khata')}</div>
            </div>
            <div className="font-bold tabular">{rupee(s.total)}</div>
          </div>
        ))}
      </div>

      {/* ---------- restock sheet */}
      <Modal open={!!restock} onClose={() => setRestock(null)} title={restock ? pick(restock.name, restock.name_kn) : ''}>
        {restock && (<>
          <div className="rounded-2xl bg-warn-soft/60 p-3 text-[14px]">{t('searched_n', { n: restock.searches })}{Number(restock.asks) > 0 ? ` · ${t('waiting_n', { n: restock.asks })}` : ''}</div>
          <div className="mt-5 label">{t('how_much_brought')}</div>
          <div className="mt-3 flex justify-center"><Stepper big value={qty} onChange={setQty} step={stepFor(restock.unit)} min={0} unit={restock.unit} /></div>
          <button onClick={doRestock} disabled={busy || !(Number(qty) > 0)} className="btn-primary mt-6 h-14 w-full text-lg"><Icon name="BellRing" size={20} />{t('stock_it')}</button>
        </>)}
      </Modal>
      <Modal open={!!fix} onClose={() => setFix(null)} title={fix ? pick(fix.name, fix.name_kn) : ''}>
        {fix && (<>
          <div className="label">{t('how_many')}</div>
          <div className="mt-3 flex justify-center"><Stepper big value={qty} onChange={setQty} step={1} min={0} /></div>
          <button onClick={() => setStock(fix.item_id, qty)} className="btn-primary mt-6 h-14 w-full text-lg">{t('save')}</button>
        </>)}
      </Modal>

      {/* ---------- "N people told" celebration */}
      <AnimatePresence>
        {told && (
          <motion.div className="fixed inset-0 z-[75] grid place-items-center bg-night/70 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={() => setTold(null)}>
            <div className="relative grid place-items-center">
              {[0, 1, 2].map((i) => <motion.span key={i} className="absolute h-40 w-40 rounded-full border-2 border-brand-300" initial={{ scale: 0.3, opacity: 1 }} animate={{ scale: 2.6, opacity: 0 }} transition={{ duration: 2, delay: i * 0.45, repeat: Infinity }} />)}
              {Array.from({ length: Math.min(told.n || 0, 10) }).map((_, i) => {
                const a = (i / Math.max(1, Math.min(told.n, 10))) * Math.PI * 2;
                return <motion.div key={i} className="absolute grid h-9 w-9 place-items-center rounded-full bg-white text-brand-700 shadow-lift" initial={{ x: 0, y: 0, scale: 0 }} animate={{ x: Math.cos(a) * 130, y: Math.sin(a) * 130, scale: 1 }} transition={{ delay: 0.3 + i * 0.07, type: 'spring', damping: 12 }}><Icon name="Smartphone" size={16} /></motion.div>;
              })}
              <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', damping: 11 }} className="relative grid h-28 w-28 place-items-center rounded-full bg-brand-500 text-white shadow-[0_0_60px_rgba(59,167,150,.8)]"><Icon name="BellRing" size={44} /></motion.div>
            </div>
            <div className="absolute bottom-24 px-8 text-center text-white">
              <div className="text-2xl font-extrabold">{told.n > 0 ? t('notified_n', { n: told.n }) : t('done')}</div>
              <div className="mt-1 text-white/70">{told.item}</div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
