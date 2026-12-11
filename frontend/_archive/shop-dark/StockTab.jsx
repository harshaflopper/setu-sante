'use client';
import { useEffect, useMemo, useState } from 'react';
import { Icon } from '@/components/ui/Icon';
import { Modal } from '@/components/ui/Modal';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n';
import { ago, api, freshness, rupee } from '@/lib/client';
import { fmtQty } from '@/lib/units';
import { Stepper, stepFor } from './bits';

const LOW = { kg: 3, l: 3, g: 500, ml: 500, bag: 3, m: 20, ft: 30 };

export function StockTab({ shop, version, onStockIn }) {
  const { t, pick } = useT();
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [q, setQ] = useState('');
  const [filter, setFilter] = useState('all');
  const [edit, setEdit] = useState(null);
  const [qty, setQty] = useState(0);
  const [price, setPrice] = useState('');

  const load = () => api(`shop/${shop.id}/stock`).then(setRows).catch((e) => toast({ title: t('error'), body: e.message, tone: 'bad' }));
  useEffect(() => { load(); /* eslint-disable-next-line */ }, [shop.id, version]);

  const isLow = (r) => Number(r.qty) <= (LOW[r.item.unit] ?? 5);
  const list = useMemo(() => (rows || []).filter((r) => {
    if (q && !`${r.item.name} ${r.item.name_kn}`.toLowerCase().includes(q.toLowerCase())) return false;
    if (filter === 'low') return isLow(r);
    if (filter === 'old') return freshness(r.updated_at) === 'old';
    return true;
  }), [rows, q, filter]);
  const groups = useMemo(() => {
    const g = {};
    list.forEach((r) => (g[r.item.category] = g[r.item.category] || []).push(r));
    return Object.entries(g);
  }, [list]);

  async function save(zero = false) {
    try {
      await api('stock', { method: 'POST', body: { shop_id: shop.id, action: 'set', item_id: edit.item.id, qty: zero ? 0 : Number(qty), price: price ? Number(price) : null } });
      setEdit(null); load();
    } catch (e) { toast({ title: t('error'), body: e.message, tone: 'bad' }); }
  }

  const lowN = (rows || []).filter(isLow).length, oldN = (rows || []).filter((r) => freshness(r.updated_at) === 'old').length;
  return (
    <div className="flex flex-col gap-3 p-4 pb-28">
      <button onClick={onStockIn} className="flex items-center gap-4 rounded-2xl bg-ink-900 p-4 text-left text-white shadow-lift">
        <div className="grid h-12 w-12 place-items-center rounded-2xl bg-white/10"><Icon name="PackagePlus" size={24} /></div>
        <div className="flex-1"><div className="text-[17px] font-bold">{t('stock_in')}</div><div className="text-[13px] text-white/60">{t('stockin_hint')}</div></div>
        <Icon name="Camera" size={22} />
      </button>
      <div className="flex h-12 items-center gap-2 rounded-2xl bg-white px-4 shadow-card ring-1 ring-ink-200/60">
        <Icon name="Search" size={18} className="text-ink-400" />
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('search_stock')} className="h-full flex-1 bg-transparent font-medium outline-none" />
      </div>
      <div className="flex gap-2">
        {[['all', t('everyone'), rows?.length], ['low', t('low'), lowN], ['old', t('old'), oldN]].map(([k, l, n]) => (
          <button key={k} onClick={() => setFilter(k)} className={`chip ${filter === k ? '!border-ink-900 !bg-ink-900 !text-white' : ''}`}>{l}<span className="opacity-60">{n ?? ''}</span></button>
        ))}
      </div>
      {!rows && [0, 1, 2, 3].map((i) => <div key={i} className="skeleton h-16 rounded-2xl" />)}
      {groups.map(([cat, rs]) => (
        <div key={cat} className="overflow-hidden rounded-2xl bg-white shadow-card">
          <div className="bg-ink-50 px-4 py-2 text-[12px] font-bold uppercase tracking-wider text-ink-500">{cat}</div>
          {rs.map((r) => {
            const f = freshness(r.updated_at), low = isLow(r);
            return (
              <button key={r.item.id} onClick={() => { setEdit(r); setQty(Number(r.qty)); setPrice(r.price ?? ''); }} className="flex w-full items-center gap-3 border-b border-ink-100 px-4 py-3 text-left last:border-0 active:bg-ink-50">
                <div className="grid h-10 w-10 place-items-center rounded-xl bg-ink-50 text-ink-600"><Icon name={r.item.icon} size={18} /></div>
                <div className="min-w-0 flex-1">
                  <div className="truncate font-semibold">{pick(r.item.name, r.item.name_kn)}</div>
                  <div className="flex items-center gap-1.5 text-[12px] text-ink-500">
                    <span className={`h-1.5 w-1.5 rounded-full ${f === 'fresh' ? 'bg-ok' : f === 'aging' ? 'bg-warn' : 'bg-ink-300'}`} />{ago(r.updated_at, t)} · {rupee(r.price)}/{r.item.unit}
                  </div>
                </div>
                <div className={`rounded-lg px-2 py-1 text-[14px] font-bold tabular ${Number(r.qty) <= 0 ? 'bg-bad-soft text-bad' : low ? 'bg-warn-soft text-warn' : 'text-ink-800'}`}>{fmtQty(r.qty, r.item.unit)}</div>
              </button>
            );
          })}
        </div>
      ))}
      <Modal open={!!edit} onClose={() => setEdit(null)} title={edit ? pick(edit.item.name, edit.item.name_kn) : ''}>
        {edit && (<>
          <div className="label">{t('t_stock')}</div>
          <div className="mt-3 flex justify-center"><Stepper big value={qty} onChange={setQty} step={stepFor(edit.item.unit)} unit={edit.item.unit} /></div>
          <div className="mt-5 label">₹ / {edit.item.unit}</div>
          <input inputMode="decimal" value={price} onChange={(e) => setPrice(e.target.value.replace(/[^0-9.]/g, ''))} className="mt-2 h-12 w-full rounded-xl border border-ink-200 px-3 text-lg font-bold outline-none focus:border-brand-500" />
          <div className="mt-1 text-[12px] text-ink-400">HSN {edit.item.hsn || '—'} · GST {Number(edit.item.gst_rate)}%</div>
          <div className="mt-5 grid grid-cols-2 gap-2">
            <button onClick={() => save(true)} className="btn-white !h-12">{t('finished')}</button>
            <button onClick={() => save(false)} className="btn-primary">{t('save')}</button>
          </div>
        </>)}
      </Modal>
    </div>
  );
}
