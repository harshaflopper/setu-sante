'use client';
import { useEffect, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Icon, ItemIcon } from '@/components/ui/Icon';
import { useT } from '@/lib/i18n';
import { ago, api, deviceId } from '@/lib/client';
import { PLACES } from '@/lib/places';
import { UNIT_KN } from '@/lib/units';
import { priceLabel } from './ResultCard';

export function ReserveModal({ open, onClose, shop, item, onDone }) {
  const { t, pick, lang } = useT();
  const [qty, setQty] = useState(1);
  const [name, setName] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  useEffect(() => { if (open) { setQty(1); setErr(''); setName(localStorage.getItem('ss_name') || ''); } }, [open]);
  if (!shop || !item) return null;
  const p = priceLabel(shop.price, item.unit, lang);
  const unit = lang === 'kn' ? UNIT_KN[item.unit] || item.unit : item.unit;
  async function send() {
    setBusy(true); setErr('');
    try {
      localStorage.setItem('ss_name', name);
      const r = await api('reserve', { method: 'POST', body: { shop_id: shop.shop_id, item_id: item.id, qty, device: deviceId(), name } });
      onDone?.(r);
    } catch (e) { setErr(e.message); } finally { setBusy(false); }
  }
  return (
    <Modal open={open} onClose={onClose} title={t('reserve_title')}>
      <div className="flex items-center gap-3 rounded-[20px] bg-d-2 p-3.5">
        <div className="grid h-14 w-14 place-items-center rounded-2xl bg-d-2 text-fg"><ItemIcon icon={item.icon} id={item.id} size={46} /></div>
        <div className="min-w-0">
          <div className="font-semibold">{pick(item.name, item.name_kn)}</div>
          <div className="truncate text-[13px] text-fg-3">{pick(shop.name, shop.name_kn)}{p ? ` · ${p.v}/${p.u}` : ''}</div>
        </div>
      </div>
      <div className="mt-5 kick">{t('how_many')}</div>
      <div className="mt-2 flex items-center gap-3">
        <button onClick={() => setQty((q) => Math.max(1, q - 1))} className="grid h-14 w-14 place-items-center rounded-2xl bg-d-2 text-fg"><Icon name="Minus" /></button>
        <div className="num flex-1 text-center text-[34px] font-semibold">{qty} <span className="text-[15px] font-medium text-fg-3">{unit}</span></div>
        <button onClick={() => setQty((q) => q + 1)} className="grid h-14 w-14 place-items-center rounded-2xl bg-d-2 text-fg"><Icon name="Plus" /></button>
      </div>
      <div className="mt-5 kick">{t('your_name')}</div>
      <input value={name} onChange={(e) => setName(e.target.value)} maxLength={40} placeholder="Manjunath"
        className="mt-2 h-14 w-full rounded-2xl bg-d-2 px-4 text-[17px] text-fg outline-none ring-1 ring-black/[.08] placeholder:text-fg-3 focus:ring-pr" />
      {err && <div className="mt-3 text-sm font-medium text-hot">{err}</div>}
      <button onClick={send} disabled={busy} className="dbtn-white mt-5 h-14 w-full text-[17px]">
        {busy ? <span className="h-5 w-5 animate-spin rounded-full border-2 border-d-bg border-t-transparent" /> : <Icon name="Send" size={19} />} {t('send')}
      </button>
    </Modal>
  );
}

export function PlacePicker({ open, onClose, current, onPick, onGps }) {
  const { t, pick } = useT();
  return (
    <Modal open={open} onClose={onClose} title={t('change_place')}>
      <button onClick={onGps} className="mb-3 flex w-full items-center gap-3 rounded-[20px] bg-pr p-4 text-left text-white">
        <div className="grid h-11 w-11 place-items-center rounded-full bg-white/20 text-white"><Icon name="LocateFixed" size={20} /></div>
        <div className="font-semibold">{t('use_gps')}</div>
      </button>
      <div className="flex flex-col gap-2">
        {PLACES.map((p) => {
          const on = current?.id === p.id;
          return (
            <button key={p.id} onClick={() => onPick(p)} className={`flex items-center gap-3 rounded-[20px] p-4 text-left ring-1 ${on ? 'bg-d-2 ring-pr' : 'ring-black/[.06]'}`}>
              <div className={`grid h-11 w-11 place-items-center rounded-full ${on ? 'bg-pr text-white' : 'bg-d-2 text-fg-2'}`}><Icon name="MapPin" size={20} /></div>
              <div className="flex-1">
                <div className="font-semibold">{pick(p.name, p.name_kn)}</div>
                <div className="text-[13px] text-fg-3">{pick(p.note, p.note_kn)}</div>
              </div>
              {on && <Icon name="Check" className="text-fg" />}
            </button>
          );
        })}
      </div>
    </Modal>
  );
}

const RES = { pending: 'res_pending', accepted: 'res_accepted', declined: 'res_declined', collected: 'res_collected', expired: 'res_expired' };
const RES_TONE = { pending: 'bg-d-3 text-fg', accepted: 'bg-pr-soft text-pr-ink', declined: 'bg-hot-soft text-hot', collected: 'bg-d-3 text-fg-3', expired: 'bg-d-3 text-fg-3' };

export function Inbox({ open, onClose, data, onShowShop }) {
  const { t, pick } = useT();
  const [tab, setTab] = useState('n');
  const notes = data?.notifications || [], asks = data?.requests || [], keeps = data?.reservations || [];
  const noteText = (n) => {
    const item = pick(n.item?.name, n.item?.name_kn);
    if (n.kind === 'restocked') return t('now_available', { item });
    if (n.kind === 'reservation') return n.title.includes('kept') ? t('kept_for_you', { item }) : t('not_kept', { item });
    return n.title;
  };
  const Tab = ({ id, label, n }) => (
    <button onClick={() => setTab(id)} className={`flex-1 rounded-full py-2.5 text-[13.5px] font-medium ${tab === id ? 'bg-pr text-white' : 'text-fg-2'}`}>
      {label}{n ? <span className={`ml-1.5 rounded-full px-1.5 text-[11px] ${tab === id ? 'bg-d-bg text-fg' : 'bg-d-4 text-fg'}`}>{n}</span> : null}
    </button>
  );
  return (
    <Modal open={open} onClose={onClose} title={t('inbox')}>
      <div className="mb-4 flex gap-1 rounded-full bg-d-2 p-1">
        <Tab id="n" label={t('inbox')} n={notes.filter((x) => !x.read).length} />
        <Tab id="a" label={t('my_asks')} n={asks.length} />
        <Tab id="k" label={t('my_keeps')} n={keeps.length} />
      </div>
      <div className="flex min-h-[200px] flex-col gap-2">
        {tab === 'n' && (notes.length ? notes.map((n) => (
          <button key={n.id} onClick={() => n.shop && onShowShop(n.shop)} className={`flex gap-3 rounded-[20px] p-3.5 text-left ${n.read ? 'bg-d-1 ring-1 ring-black/[.06]' : 'bg-d-2 ring-1 ring-black/[.08]'}`}>
            <div className={`grid h-11 w-11 shrink-0 place-items-center rounded-full ${n.kind === 'restocked' ? 'bg-pr text-white' : 'bg-d-3 text-fg'}`}>
              <Icon name={n.kind === 'restocked' ? 'PackageCheck' : 'Hand'} size={19} />
            </div>
            <div className="min-w-0">
              <div className="font-semibold leading-snug">{noteText(n)}</div>
              <div className="mt-0.5 text-[13px] text-fg-2">{pick(n.shop?.name, n.shop?.name_kn)}{n.shop?.landmark ? ` · ${pick(n.shop.landmark, n.shop.landmark_kn)}` : ''}</div>
              <div className="mt-1 text-[12px] text-fg-3">{ago(n.created_at, t)}</div>
            </div>
          </button>
        )) : <Empty t={t} />)}
        {tab === 'a' && (asks.length ? asks.map((r) => (
          <div key={r.id} className="flex items-center gap-3 rounded-[20px] bg-d-1 p-3.5 ring-1 ring-black/[.06]">
            <div className="grid h-12 w-12 place-items-center rounded-xl bg-d-2 text-fg-2"><ItemIcon icon={r.item?.icon} id={r.item?.id} size={40} /></div>
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{pick(r.item?.name, r.item?.name_kn)}</div>
              <div className="text-[13px] text-fg-3">{r.status === 'fulfilled' ? pick(r.shop?.name, r.shop?.name_kn) : t('others_asked', { n: r.asks })}</div>
            </div>
            <span className={`rounded-full px-2.5 py-1 text-[12px] font-medium ${r.status === 'fulfilled' ? 'bg-pr text-white' : 'bg-d-3 text-fg-2'}`}>{r.status === 'fulfilled' ? t('arrived') : t('waiting')}</span>
          </div>
        )) : <Empty t={t} />)}
        {tab === 'k' && (keeps.length ? keeps.map((r) => (
          <button key={r.id} onClick={() => r.shop && onShowShop(r.shop)} className="flex items-center gap-3 rounded-[20px] bg-d-1 p-3.5 text-left ring-1 ring-black/[.06]">
            <div className="grid h-12 w-12 place-items-center rounded-xl bg-d-2 text-fg-2"><ItemIcon icon={r.item?.icon} id={r.item?.id} size={40} /></div>
            <div className="min-w-0 flex-1">
              <div className="font-semibold">{pick(r.item?.name, r.item?.name_kn)} · {Number(r.qty)} {r.item?.unit}</div>
              <div className="truncate text-[13px] text-fg-3">{pick(r.shop?.name, r.shop?.name_kn)}</div>
            </div>
            <span className={`rounded-full px-2.5 py-1 text-[12px] font-medium ${RES_TONE[r.status]}`}>{t(RES[r.status])}</span>
          </button>
        )) : <Empty t={t} />)}
      </div>
    </Modal>
  );
}

const Empty = ({ t }) => (
  <div className="grid flex-1 place-items-center py-10 text-center text-fg-3">
    <div><Icon name="Inbox" size={34} className="mx-auto mb-2" />{t('no_updates')}</div>
  </div>
);
