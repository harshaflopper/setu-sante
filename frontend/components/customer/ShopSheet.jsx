'use client';
// A shop, as a customer sees it: where it is (landmark first), open or not, call / directions,
// what it has right now (updated by itself from the shop's bills and stock), and after a visit:
// "got it" / "it wasn't there", which feeds the shopkeeper's "still have it?" check.
import { useEffect, useMemo, useState } from 'react';
import { Modal } from '@/components/ui/Modal';
import { Icon, ItemIcon, ShopPic } from '@/components/ui/Icon';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n';
import { api, ago, deviceId, dist, isOpen, travel } from '@/lib/client';
import { CATEGORY } from '@/lib/places';
import { priceLabel } from './ResultCard';

export function ShopSheet({ open, onClose, shop: lite, item, onGo }) {
  const { t, pick, lang } = useT();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [q, setQ] = useState('');
  const [all, setAll] = useState(false);
  const [told, setTold] = useState(null);
  const id = lite?.shop_id || lite?.id;

  useEffect(() => {
    if (!open || !id) return;
    setData(null); setQ(''); setAll(false); setTold(null);
    api(`shops/${id}`).then(setData).catch((e) => toast({ title: t('error'), body: e.message, tone: 'bad' }));
  }, [open, id]); // eslint-disable-line react-hooks/exhaustive-deps

  const items = useMemo(() => {
    let list = data?.items || [];
    // the thing the customer searched for comes first
    if (item) list = [...list.filter((x) => x.item_id === item.id), ...list.filter((x) => x.item_id !== item.id)];
    const s = q.trim().toLowerCase();
    return s ? list.filter((x) => `${x.name} ${x.name_kn || ''}`.toLowerCase().includes(s)) : list;
  }, [data, q, item]);

  if (!lite) return null;
  const s = { ...lite, ...(data?.shop || {}) };
  const openNow = isOpen(s.opens, s.closes);
  const cat = CATEGORY[s.category] || CATEGORY.general;
  const shown = all || q ? items : items.slice(0, 24);

  async function report(kind) {
    setTold(kind);
    try { await api('report', { method: 'POST', body: { shop_id: id, item_id: item.id, kind, device: deviceId() } }); }
    catch (e) { setTold(null); toast({ title: t('error'), body: e.message, tone: 'bad' }); }
  }

  return (
    <Modal open={open} onClose={onClose} title={pick(cat.en, cat.kn)}>
      {/* the shop's signboard: big name in the reader's language, the other language small, like painted boards */}
      <div className="rounded-[22px] bg-pr-soft p-1.5 text-pr-ink">
        <div className="flex items-center gap-3 rounded-[17px] border border-pr/25 px-4 py-3.5">
          <div className="min-w-0 flex-1">
            <div className="font-serifkn text-[25px] leading-[1.15]">{pick(s.name, s.name_kn)}</div>
            {s.name_kn && s.name && <div className="mt-1 truncate text-[11px] font-semibold uppercase tracking-[.14em] text-pr-ink/60">{lang === 'kn' ? s.name : s.name_kn}</div>}
          </div>
          <span className="grid h-16 w-16 shrink-0 place-items-center overflow-hidden rounded-2xl bg-white"><ShopPic id={s.id} icon={cat.icon} size={64} /></span>
        </div>
      </div>
      <div className="mt-3 flex items-center gap-1.5 text-[14px] text-fg-2"><Icon name="MapPin" size={15} className="shrink-0 text-fg-3" /><span className="min-w-0 truncate">{pick(s.landmark, s.landmark_kn) || s.village}</span></div>
      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] text-fg-3">
        {s.distance_m != null && <span className="num text-fg">{dist(s.distance_m, t)}</span>}
        {s.distance_m != null && <span>{travel(s.distance_m, t)}</span>}
        <span className={openNow ? 'text-fg-2' : 'text-hot'}>{openNow ? t('open_now') : t('closed')}{s.opens && s.closes ? ` · ${String(s.opens).slice(0, 5)}–${String(s.closes).slice(0, 5)}` : ''}</span>
      </div>

      <div className="mt-4 grid grid-cols-2 gap-2">
        <button onClick={() => onGo?.(s)} className="dbtn-white h-12 text-[15px]"><Icon name="Navigation" size={17} />{t('go')}</button>
        <a href={s.phone ? `tel:${s.phone}` : undefined} className={`dbtn-dark h-12 text-[15px] ${s.phone ? '' : 'pointer-events-none opacity-40'}`}><Icon name="Phone" size={17} />{t('call')}</a>
      </div>

      {item && (
        <div className="mt-4 rounded-[20px] bg-d-2 p-4">
          {told ? (
            <div className="flex items-center gap-3">
              <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-pr text-white"><Icon name="Check" size={17} strokeWidth={2.6} /></span>
              <div className="text-[14px] leading-snug">{t(told === 'was_there' ? 'cu_thanks_got' : 'cu_thanks_not')}</div>
            </div>
          ) : (<>
            <div className="text-[15px] font-medium">{t('cu_went')} <span className="text-fg-3">· {pick(item.name, item.name_kn)}</span></div>
            <div className="mt-0.5 text-[12.5px] text-fg-3">{t('cu_went_s')}</div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button onClick={() => report('was_there')} className="dbtn-dark h-11 text-[14px]"><Icon name="Check" size={16} />{t('cu_got')}</button>
              <button onClick={() => report('not_there')} className="dbtn-dark h-11 text-[14px]"><Icon name="X" size={16} />{t('cu_not_there')}</button>
            </div>
          </>)}
        </div>
      )}

      <div className="mt-6 flex items-end justify-between gap-3">
        <div>
          <div className="kick">{t('cu_shop_has')}</div>
          <div className="mt-1 flex items-center gap-1.5 text-[12px] text-fg-3"><span className="livedot h-1.5 w-1.5 rounded-full bg-fg-2" />{t('cu_items_live')}</div>
        </div>
        {data && <div className="num text-[13px] text-fg-2">{t('items_n', { n: data.items.length })}</div>}
      </div>

      {data && data.items.length > 12 && (
        <div className="mt-3 flex h-11 items-center gap-2 rounded-full bg-d-2 px-4 ring-1 ring-black/[.06]">
          <Icon name="Search" size={17} className="text-fg-3" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('cu_shop_find')} className="h-full flex-1 bg-transparent text-[15px] outline-none placeholder:text-fg-3" />
        </div>
      )}

      <div className="mt-2">
        {!data ? [0, 1, 2, 3].map((i) => <div key={i} className="my-2 h-11 animate-pulse rounded-xl bg-d-2" />)
          : !data.items.length ? <div className="py-8 text-center text-[14px] text-fg-3">{t('cu_no_items')}</div>
          : shown.map((x) => {
            const p = priceLabel(x.price, x.unit, lang);
            const hit = item && x.item_id === item.id;
            return (
              <div key={x.item_id} className={`flex items-center gap-3 border-b border-black/[.05] py-2.5 last:border-0 ${hit ? '-mx-2 rounded-xl border-0 bg-d-2 px-2' : ''}`}>
                <span className="grid h-11 w-11 shrink-0 place-items-center rounded-xl bg-d-2 text-fg-2"><ItemIcon icon={x.icon} id={x.item_id} size={38} /></span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14.5px]">{pick(x.name, x.name_kn)}</div>
                  <div className="text-[11.5px] text-fg-3">{ago(x.updated_at, t)}</div>
                </div>
                {p && <div className="num shrink-0 text-[14px] text-fg-2">{p.v}<span className="text-[11px] text-fg-3"> /{p.u}</span></div>}
              </div>
            );
          })}
        {data && !all && !q && items.length > 24 && (
          <button onClick={() => setAll(true)} className="mt-2 h-11 w-full rounded-full bg-d-2 text-[14px] text-fg-2">{t('cu_more', { n: items.length - 24 })}</button>
        )}
      </div>
    </Modal>
  );
}
