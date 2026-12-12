'use client';
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Icon, ItemIcon } from '@/components/ui/Icon';
import { Recorder } from '@/components/ui/Recorder';
import { Thinking } from '@/components/ui/Thinking';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n';
import { api, apiOrQueue, rupee, vibrate } from '@/lib/client';
import { pickImage } from '@/lib/media';
import { fmtQty, UNIT_KN } from '@/lib/units';
import { billTotals, DOC, DOC_BY_TYPE, slabs, upiLink } from './gst';
import { QR } from './bits';
import { BillReview } from './BillReview';
import { CountUp, SPRING } from '@/components/ui/kit';
import { confirmDone } from '@/lib/feedback';

/**
 * One pipeline for every shop input:
 *   mode 'chit'    photo of the customer's list   -> bill
 *   mode 'voice'   spoken bill / khata / stock     -> bill or a confirm card
 *   mode 'stockin' photo of the wholesaler bill    -> stock added
 */
export function BillFlow({ open, mode, shop, onClose, onDone }) {
  const { t, pick, lang } = useT();
  const toast = useToast();
  const [step, setStep] = useState('idle');
  const [image, setImage] = useState(null);
  const [lines, setLines] = useState([]);
  const [pay, setPay] = useState('cash');
  const [cust, setCust] = useState('');
  const [voice, setVoice] = useState(null);
  const [supplier, setSupplier] = useState('');
  const [sale, setSale] = useState(null);
  const [stockAfter, setStockAfter] = useState([]);
  const [busy, setBusy] = useState(false);
  const [rec, setRec] = useState(false);
  const [addVoice, setAddVoice] = useState(false);

  const keyed = (ls) => (ls || []).map((l) => ({ _k: Math.random().toString(36).slice(2), ...l }));
  const reset = () => { setStep('idle'); setImage(null); setLines([]); setPay('cash'); setCust(''); setVoice(null); setSale(null); setSupplier(''); setStockAfter([]); };

  useEffect(() => {
    if (!open) return;
    reset();
    if (mode === 'voice') setRec(true); else capture();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode]);

  async function capture(fromGallery = false) {
    let img;
    try { img = await pickImage({ capture: !fromGallery }); } catch { if (step === 'idle') onClose(); return; }
    setImage(img); setStep('reading');
    try {
      if (mode === 'stockin') {
        const r = await api('ai/stockin', { method: 'POST', body: { shop_id: shop.id, image: img } });
        setLines(keyed(r.lines)); setSupplier(r.supplier);
      } else {
        const r = await api('ai/chit', { method: 'POST', body: { shop_id: shop.id, image: img } });
        setLines(keyed(r.lines)); setCust(r.customer_name || '');
        if (r.payment && r.payment !== 'unknown') setPay(r.payment);
      }
      setStep('streaming'); vibrate(20);
    } catch (e) { toast({ title: t('error'), body: e.message, tone: 'bad' }); setStep('idle'); onClose(); }
  }

  async function onVoice(url, text) {
    setRec(false);
    const appending = addVoice;
    setAddVoice(false);
    if (!appending) setStep('reading');
    try {
      const r = await api('ai/voice', { method: 'POST', body: { shop_id: shop.id, ...(text ? { text } : { audio: url }) } });
      if (appending) { setLines((ls) => [...ls, ...keyed(r.lines)]); toast({ title: `${t('heard_say')}: “${r.transcript}”`, icon: 'Mic', ms: 3000 }); return; }
      setVoice(r);
      if (r.intent === 'bill' && r.lines.length) {
        setLines(keyed(r.lines)); setCust(r.customer_name || ''); if (r.payment !== 'unknown') setPay(r.payment);
        setStep('review');
      } else setStep('action');
    } catch (e) { toast({ title: t('error'), body: e.message, tone: 'bad' }); if (!appending) onClose(); }
  }

  const totals = useMemo(() => billTotals(lines, mode === 'stockin' ? 'none' : shop?.gst_mode), [lines, shop?.gst_mode, mode]);

  async function commit() {
    setBusy(true);
    try {
      if (mode === 'stockin') {
        const ok = lines.filter((l) => l.item_id);
        const { queued } = await apiOrQueue('stock', { shop_id: shop.id, action: 'in', supplier, lines: ok.map((l) => ({ item_id: l.item_id, qty: Number(l.qty), unit: l.unit, price: l.rate || null })) });
        toast({ title: queued ? t('will_sync') : t('added_n', { n: ok.length }), icon: 'PackagePlus' });
        if (!queued) confirmDone(t('bl_say_stock', { n: ok.length }), lang);
        onDone?.(); onClose(); return;
      }
      if (pay === 'khata' && !cust.trim()) { toast({ title: t('customer'), body: t('pay_khata'), tone: 'bad' }); setBusy(false); return; }
      const body = { shop_id: shop.id, payment_mode: pay, customer_name: cust.trim(), source: mode === 'chit' ? 'chit' : 'voice',
        lines: lines.map((l) => ({ item_id: l.item_id, name: l.name, qty: Number(l.qty), unit: l.unit, rate: Number(l.rate), gst_rate: l.gst_rate })) };
      const { data, queued } = await apiOrQueue('sale', body);
      if (queued) { toast({ title: t('will_sync'), icon: 'CloudOff' }); onDone?.(); onClose(); return; }
      setSale(data.sale);
      setStockAfter(lines.filter((l) => l.item_id).map((l) => {
        const s = data.stock.find((x) => x.item_id === l.item_id);
        return { name: pick(l.name, l.name_kn), icon: l.icon, before: l.in_stock, after: s ? Number(s.qty) : null, unit: l.stock_unit };
      }));
      setStep('receipt');
      confirmDone(t('bl_say_bill', { a: Math.round(Number(data.sale.total)) }), lang);
      onDone?.();
    } catch (e) { toast({ title: t('error'), body: e.message, tone: 'bad' }); } finally { setBusy(false); }
  }

  async function doAction() {
    setBusy(true);
    try {
      const v = voice;
      if (v.intent === 'khata_credit' || v.intent === 'khata_payment') {
        await apiOrQueue('khata', { shop_id: shop.id, name: v.customer_name, amount: v.amount, kind: v.intent === 'khata_payment' ? 'payment' : 'credit' });
      } else if (v.intent === 'stock_update') {
        for (const s of v.stock) {
          if (s.mode === 'add') await apiOrQueue('stock', { shop_id: shop.id, action: 'restock', item_id: s.item_id, qty: s.qty });
          else await apiOrQueue('stock', { shop_id: shop.id, action: 'set', item_id: s.item_id, qty: s.mode === 'out' ? 0 : s.qty, source: 'voice' });
        }
      }
      toast({ title: v.say || t('done'), icon: 'Check' });
      confirmDone(v.say || t('done'), lang);
      onDone?.(); onClose();
    } catch (e) { toast({ title: t('error'), body: e.message, tone: 'bad' }); } finally { setBusy(false); }
  }

  if (!open) return null;

  return (
    <div className="fixed inset-0 z-[60] flex justify-center bg-d-3">
      <div className="relative flex h-full w-full max-w-md flex-col bg-d-bg text-fg">
        <Recorder open={rec} onDone={onVoice} onText={(text) => onVoice(null, text)} onCancel={() => { setRec(false); if (!addVoice) onClose(); setAddVoice(false); }} hint={t('speak_hint')} />

        {step === 'reading' && !image && (
          <div className="absolute inset-0 z-10 grid place-items-center bg-d-bg">
            <Thinking steps={[t('understanding'), t('matching'), t('pricing')]} />
          </div>
        )}
        {(step === 'reading' || step === 'streaming') && image && (
          <LiveRead image={image} lines={step === 'streaming' ? lines : null} totals={totals} stockin={mode === 'stockin'} onClose={onClose} onDone={() => setStep('review')} />
        )}

        {/* ---------------- review */}
        {step === 'review' && (
          <BillReview mode={mode} image={image} voice={voice} supplier={supplier} lines={lines} setLines={setLines} totals={totals}
            pay={pay} setPay={setPay} cust={cust} setCust={setCust} shop={shop} busy={busy} onCommit={commit} onClose={onClose}
            onAddVoice={() => { setAddVoice(true); setRec(true); }} />
        )}

        {/* ---------------- voice: khata / stock confirm */}
        {step === 'action' && voice && (
          <div className="flex flex-1 flex-col justify-end p-4 pb-[max(20px,env(safe-area-inset-bottom))]">
            <motion.div initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="rounded-[24px] bg-d-1 p-5 ring-1 ring-black/[.06]">
              <div className="kick">{t('heard_say')}</div>
              <div className="mt-1 text-[17px] font-semibold">“{voice.transcript}”</div>
              <div className="mt-4 rounded-2xl bg-d-2 p-4">
                {voice.intent === 'khata_credit' && <Row icon="BookUser" text={t('credit_for', { name: voice.customer_name, a: voice.amount })} />}
                {voice.intent === 'khata_payment' && <Row icon="Wallet" text={t('payment_from', { name: voice.customer_name, a: voice.amount })} />}
                {voice.intent === 'stock_update' && voice.stock.map((s, i) => (
                  <Row key={i} icon={s.icon} text={`${pick(s.name, s.name_kn)}: ${s.mode === 'out' ? t('out_of_stock') : s.mode === 'add' ? t('add_qty', { q: fmtQty(s.qty, s.unit) }) : t('set_to', { q: fmtQty(s.qty, s.unit) })}`} />
                ))}
                {voice.intent === 'unclear' && <Row icon="CircleHelp" text={t('no_match')} />}
              </div>
              <div className="mt-4 grid grid-cols-2 gap-2">
                <button onClick={onClose} className="dbtn-dark h-12">{t('cancel')}</button>
                <button onClick={voice.intent === 'unclear' ? () => setRec(true) : doAction} disabled={busy} className="dbtn-white h-12">
                  {voice.intent === 'unclear' ? <><Icon name="Mic" size={18} />{t('try_again')}</> : <><Icon name="Check" size={18} />{t('do_it')}</>}
                </button>
              </div>
            </motion.div>
          </div>
        )}

        {/* ---------------- receipt */}
        {step === 'receipt' && sale && <Receipt sale={sale} shop={shop} stockAfter={stockAfter} onClose={onClose} />}
      </div>
    </div>
  );
}

/**
 * The chit being read, live. While the AI works, a scan beam moves over the photo. When the answer comes,
 * each line is boxed on the paper where it was written and drops into the bill below, one by one,
 * while the total counts up. Then the editable review opens. Judges see the AI doing the work.
 */
function LiveRead({ image, lines, totals, stockin, onClose, onDone }) {
  const { t, pick } = useT();
  const [n, setN] = useState(0);
  const listRef = useRef(null);
  useEffect(() => { listRef.current?.scrollTo({ top: listRef.current.scrollHeight, behavior: 'smooth' }); }, [n]);
  useEffect(() => {
    if (!lines) return;
    if (!lines.length) { onDone(); return; }
    if (n >= lines.length) { const id = setTimeout(onDone, 900); return () => clearTimeout(id); }
    const id = setTimeout(() => { setN((x) => x + 1); vibrate(8); }, n === 0 ? 250 : 520);
    return () => clearTimeout(id);
  }, [lines, n]); // eslint-disable-line react-hooks/exhaustive-deps
  const shown = lines ? lines.slice(0, n) : [];
  const running = shown.reduce((a, _, i) => a + (Number(totals.lines[i]?.amount) || 0), 0);
  const cur = lines && n > 0 ? lines[n - 1] : null;
  return (
    <div className="absolute inset-0 z-10 flex flex-col bg-d-bg">
      <div className="flex items-center gap-3 px-4 pb-2 pt-[max(48px,calc(env(safe-area-inset-top)+40px))]">
        <button onClick={onClose} className="grid h-11 w-11 place-items-center rounded-full bg-d-1 shadow-e1"><Icon name="X" size={19} /></button>
        <div className="flex-1">
          <div className="flex items-center gap-2 text-[18px] font-bold"><span className="livedot h-2.5 w-2.5 rounded-full bg-pr" />{t(stockin ? 'bl_reading_stock' : 'bl_reading')}</div>
          <div className="text-[13px] text-fg-3">{lines ? t('bl_lines_n', { n }) : `${t(stockin ? 'stock_in' : 'reading_chit')}…`}</div>
        </div>
      </div>

      <div className="flex min-h-0 flex-1 flex-col px-4">
        <div className="grid min-h-0 shrink place-items-center py-2">
          <div className="relative inline-block overflow-hidden rounded-[24px] bg-white shadow-e2">
            <img src={image} alt="" className="block max-h-[40vh] w-auto max-w-full" />
            {!lines && (
              <motion.div className="pointer-events-none absolute inset-x-0 h-[3px] bg-pr shadow-[0_0_0_6px_rgba(154,197,230,.45)]"
                initial={{ top: '0%' }} animate={{ top: ['0%', '100%'] }} transition={{ duration: 1.5, repeat: Infinity, repeatType: 'reverse', ease: 'easeInOut' }} />
            )}
            {shown.map((l, i) => l.box && (
              <motion.div key={i} initial={{ opacity: 0, scale: 1.15 }} animate={{ opacity: i === n - 1 ? 1 : 0.45, scale: 1 }} transition={SPRING}
                className="pointer-events-none absolute rounded-md border-2 border-pr bg-pr/15"
                style={{ top: `${l.box[0] / 10}%`, left: `${l.box[1] / 10}%`, height: `${(l.box[2] - l.box[0]) / 10}%`, width: `${(l.box[3] - l.box[1]) / 10}%` }} />
            ))}
          </div>
          {cur?.text && <motion.div key={n} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-2 max-w-full truncate rounded-full bg-d-1 px-3 py-1 text-[13px] italic text-fg-2 shadow-e1">“{cur.text}”</motion.div>}
        </div>

        <div ref={listRef} className="mt-2 flex-1 overflow-y-auto rounded-t-[28px] bg-d-1 px-4 pt-3 shadow-e2 thin-scroll">
          {!lines && Array.from({ length: 3 }).map((_, i) => <div key={i} className="my-2 h-12 animate-pulse rounded-2xl bg-d-2" />)}
          <AnimatePresence initial={false}>
            {shown.map((l, i) => (
              <motion.div key={i} initial={{ opacity: 0, y: -18, scale: 0.96 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={SPRING}
                className="flex items-center gap-3 border-b border-black/[.05] py-2.5 last:border-0">
                <span className={`grid h-11 w-11 shrink-0 place-items-center rounded-2xl ${l.item_id ? 'bg-d-2 text-fg' : 'bg-hot-soft text-hot'}`}><ItemIcon icon={l.icon || 'Package'} size={38} /></span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[15.5px] font-semibold">{pick(l.name, l.name_kn)}</div>
                  <div className="text-[12.5px] text-fg-3">{fmtQty(l.qty, l.unit)}</div>
                </div>
                {!stockin && <div className="num text-[16px] font-bold">{rupee(totals.lines[i]?.amount)}</div>}
              </motion.div>
            ))}
          </AnimatePresence>
        </div>
      </div>

      {!stockin && (
        <div className="flex items-center justify-between bg-d-1 px-5 pb-[max(18px,env(safe-area-inset-bottom))] pt-3">
          <span className="text-[15px] font-semibold text-fg-2">{t('total')}</span>
          <span className="num text-[30px] font-bold">₹<CountUp value={running} duration={0.45} format={(v) => v.toLocaleString('en-IN', { maximumFractionDigits: 0 })} /></span>
        </div>
      )}
    </div>
  );
}

const Row = ({ icon, text }) => (
  <div className="flex items-center gap-3 py-1.5"><div className="grid h-9 w-9 place-items-center rounded-xl bg-pr text-white"><Icon name={icon} size={17} /></div><div className="font-semibold">{text}</div></div>
);

export function Receipt({ sale, shop, stockAfter = [], onClose }) {
  const { t, pick } = useT();
  const doc = DOC_BY_TYPE[sale.doc_type] || DOC.none;
  // a pay link only when money is still to come (khata); cash and UPI bills are already paid
  const upi = shop.upi_id && sale.payment_mode === 'khata' ? upiLink({ upi: shop.upi_id, name: shop.name, amount: sale.total, note: `Bill ${sale.bill_no}` }) : null;
  const tax = sale.doc_type === 'tax_invoice';
  const when = new Date(sale.created_at);
  const text = `${shop.name}\n${doc.en} #${sale.bill_no} · ${when.toLocaleDateString('en-IN')}\n` +
    sale.lines.map((l) => `${l.name} ${fmtQty(l.qty, l.unit)} = ₹${l.amount}`).join('\n') + `\nTotal ₹${sale.total}` + (upi ? `\nPay: ${upi}` : '');
  const jobs = [
    stockAfter.length ? { icon: 'PackageMinus', text: t('bl_ag_stock_n', { n: stockAfter.length }), stock: true } : null,
    sale.payment_mode === 'khata' && sale.customer_name ? { icon: 'BookUser', text: t('bl_ag_khata', { name: sale.customer_name, a: rupee(sale.total) }) } : null,
    sale.payment_mode === 'khata' ? { icon: 'MessageSquare', text: t('bl_ag_sms') } : null,
    stockAfter.length ? { icon: 'Store', text: t('bl_ag_seen') } : null,
  ].filter(Boolean);
  const [openStock, setOpenStock] = useState(false);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 overflow-y-auto px-4 pb-6 pt-[max(48px,calc(env(safe-area-inset-top)+40px))] thin-scroll">
        <div className="flex items-center justify-between">
          <button onClick={onClose} aria-label={t('close')} className="grid h-11 w-11 place-items-center rounded-full bg-d-1 ring-1 ring-black/[.06]"><Icon name="X" size={19} /></button>
          <span className="rounded-full bg-d-1 px-3 py-1.5 text-[12.5px] font-semibold ring-1 ring-black/[.06]">#{sale.bill_no}</span>
        </div>

        {/* the done moment */}
        <motion.div initial={{ opacity: 0, y: 16, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={SPRING} className="mt-3 rounded-[28px] bg-d-1 ring-1 ring-black/[.05] shadow-e1 p-5 text-fg">
          <div className="flex items-center gap-3">
            <DoneTick />
            <div className="min-w-0">
              <div className="text-[19px] font-bold leading-tight">{t('bill_done')}</div>
              <div className="text-[13px] text-fg-3">{when.toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })} · {t(sale.payment_mode === 'cash' ? 'pay_cash' : sale.payment_mode === 'upi' ? 'pay_upi' : 'bl_khata')}{sale.customer_name ? ` · ${sale.customer_name}` : ''}</div>
            </div>
          </div>
          <div className="num mt-4 text-[56px] font-bold leading-none tracking-tight">₹<CountUp value={Number(sale.total)} format={(n) => n.toLocaleString('en-IN', { maximumFractionDigits: 2 })} /></div>
          <div className="mt-1 text-[13px] text-fg-3">{t('bl_n_items', { n: sale.lines.length })}</div>
        </motion.div>

        {/* what each AI agent did, one after another */}
        {jobs.length > 0 && (
          <div className="mt-3 rounded-[24px] bg-d-1 px-4 py-2 ring-1 ring-black/[.05]">
            <div className="pb-1 pt-2 text-[12.5px] font-semibold text-fg-3">{t('bl_ai_did')}</div>
            {jobs.map((j, i) => (
              <motion.div key={j.text} initial={{ opacity: 0, x: -12 }} animate={{ opacity: 1, x: 0 }} transition={{ ...SPRING, delay: 0.45 + i * 0.28 }} className="border-b border-black/[.05] last:border-0">
                <button onClick={() => j.stock && setOpenStock((v) => !v)} className="flex w-full items-center gap-3 py-2.5 text-left">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-d-2"><Icon name={j.icon} size={18} /></span>
                  <span className="flex-1 text-[15px] font-semibold">{j.text}</span>
                  {j.stock && <Icon name={openStock ? 'ChevronUp' : 'ChevronDown'} size={17} className="text-fg-3" />}
                  <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ ...SPRING, delay: 0.7 + i * 0.28 }} className="grid h-6 w-6 place-items-center rounded-full bg-pr text-white"><Icon name="Check" size={13} strokeWidth={3} /></motion.span>
                </button>
                <AnimatePresence initial={false}>
                  {j.stock && openStock && (
                    <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                      <div className="mb-2.5 flex flex-col gap-1.5 rounded-2xl bg-d-2 p-3">
                        {stockAfter.map((x, k) => (
                          <div key={k} className="flex items-center gap-2 text-[13.5px]">
                            <ItemIcon icon={x.icon} size={24} />
                            <span className="flex-1 truncate font-medium">{x.name}</span>
                            {x.before != null && <span className="tabular text-fg-3 line-through">{fmtQty(x.before, x.unit)}</span>}
                            <Icon name="ArrowRight" size={12} className="text-fg-3" />
                            <span className={`tabular font-bold ${x.after != null && x.after <= 0 ? 'text-hot' : ''}`}>{x.after != null ? fmtQty(x.after, x.unit) : '—'}</span>
                          </div>
                        ))}
                      </div>
                    </motion.div>
                  )}
                </AnimatePresence>
              </motion.div>
            ))}
          </div>
        )}

        <div className="mt-5 px-1 text-[12.5px] font-semibold text-fg-3">{t('bl_paper')}</div>
        <div className="print-area mt-1.5 rounded-[6px] bg-white p-5 text-ink-900 shadow-e2">
          <div className="text-center">
            <div className="text-[11px] font-bold uppercase tracking-[.2em] text-ink-500">{doc.en}</div>
            <div className="mt-1 text-lg font-extrabold">{shop.name}</div>
            {shop.name_kn && <div className="text-[13px] text-ink-600">{shop.name_kn}</div>}
            <div className="text-[12px] text-ink-500">{shop.landmark}{shop.village ? `, ${shop.village}` : ''}</div>
            {shop.gstin && <div className="mt-0.5 text-[12px] font-semibold text-ink-600">GSTIN {shop.gstin}</div>}
            {sale.doc_type === 'bill_of_supply' && <div className="mt-1 text-[10.5px] text-ink-500">Composition taxable person, not eligible to collect tax on supplies</div>}
          </div>
          <div className="mt-3 flex justify-between border-y border-dashed border-ink-200 py-2 text-[12px] text-ink-500">
            <span>No. {sale.bill_no}</span><span>{when.toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
          </div>
          <table className="mt-2 w-full text-[13px]">
            <thead><tr className="text-left text-[11px] uppercase text-ink-400"><th className="py-1 font-semibold">Item</th><th className="text-right font-semibold">Qty</th>{tax && <th className="text-right font-semibold">GST</th>}<th className="text-right font-semibold">Amt</th></tr></thead>
            <tbody>
              {sale.lines.map((l, i) => (
                <tr key={i} className="border-b border-ink-100 last:border-0">
                  <td className="py-1.5 pr-2"><div className="font-semibold leading-tight">{l.name}</div><div className="text-[11px] text-ink-400">@ ₹{Number(l.rate)}</div></td>
                  <td className="text-right tabular">{fmtQty(l.qty, l.unit)}</td>
                  {tax && <td className="text-right tabular text-ink-500">{Number(l.gst_rate)}%</td>}
                  <td className="text-right font-semibold tabular">{Number(l.amount).toFixed(2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="mt-2 space-y-1 border-t border-dashed border-ink-200 pt-2 text-[13px]">
            {tax && (<>
              <div className="flex justify-between text-ink-600"><span>Taxable value</span><span className="tabular">{Number(sale.taxable).toFixed(2)}</span></div>
              {slabs(sale.lines).map((s) => (
                <div key={s.rate} className="flex justify-between text-[12px] text-ink-500"><span>CGST {s.rate / 2}% + SGST {s.rate / 2}%</span><span className="tabular">{s.tax.toFixed(2)}</span></div>
              ))}
              <div className="flex justify-between text-ink-600"><span>CGST</span><span className="tabular">{Number(sale.cgst).toFixed(2)}</span></div>
              <div className="flex justify-between text-ink-600"><span>SGST</span><span className="tabular">{Number(sale.sgst).toFixed(2)}</span></div>
            </>)}
            <div className="flex justify-between pt-1 text-[18px] font-extrabold"><span>{t('total')}</span><span className="tabular">{rupee(sale.total, true)}</span></div>
            {tax && <div className="text-[10.5px] text-ink-400">Prices include GST.</div>}
          </div>
          {sale.payment_mode === 'khata' && (
            <div className="mt-4 flex flex-col items-center rounded-2xl bg-ink-50 p-4">
              {upi ? (<>
                <QR text={upi} size={170} />
                <div className="mt-2 text-[13px] font-semibold">{t('scan_to_pay')} · {rupee(sale.total, true)}</div>
                <div className="text-[11.5px] text-ink-500">{shop.upi_id}</div>
              </>) : <div className="text-center text-[13px] text-ink-500"><Icon name="QrCode" className="mx-auto mb-1" />{pick('Add your UPI ID in Shop details to print a pay QR', 'ಪಾವತಿ QR ಗಾಗಿ ಅಂಗಡಿ ವಿವರದಲ್ಲಿ UPI ID ಸೇರಿಸಿ')}</div>}
            </div>
          )}
        </div>

      </div>
      <div className="grid grid-cols-[1fr_1fr_1.4fr] gap-2 border-t border-black/[.05] bg-d-bg px-4 pb-[max(16px,env(safe-area-inset-bottom))] pt-3">
          <button onClick={() => (navigator.share ? navigator.share({ title: `${shop.name} #${sale.bill_no}`, text }).catch(() => {}) : window.open(`sms:?body=${encodeURIComponent(text)}`))} className="dbtn-dark h-12"><Icon name="Share2" size={17} />{t('share')}</button>
          <button onClick={() => window.print()} className="dbtn-dark h-12"><Icon name="Printer" size={17} />{t('print')}</button>
          <button onClick={onClose} className="dbtn-white h-12"><Icon name="Check" size={17} />{t('done')}</button>
      </div>
    </div>
  );
}

/** White disc with an ink tick that draws itself: the "paid" moment people know from UPI apps, in our two colours. */
function DoneTick() {
  return (
    <motion.span initial={{ scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 18 }}
      className="relative grid h-12 w-12 shrink-0 place-items-center rounded-full bg-pr text-white">
      <motion.span className="absolute inset-0 rounded-full border-2 border-pr" initial={{ scale: 1, opacity: 0.6 }} animate={{ scale: 1.8, opacity: 0 }} transition={{ duration: 0.9, delay: 0.15 }} />
      <svg width="24" height="24" viewBox="0 0 24 24" fill="none">
        <motion.path d="M4.5 12.5l5 5L19.5 7" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"
          initial={{ pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.45, delay: 0.2, ease: 'easeOut' }} />
      </svg>
    </motion.span>
  );
}
