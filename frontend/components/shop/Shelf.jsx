'use client';
// The shop's shelf. It looks like a shelf (product photos standing on rows), and each row is something the shopkeeper
// would otherwise keep in his head: what to bring from the market, what people nearby asked for that he does not keep,
// what is selling fast, what has not moved in a month, what just came in. Expiry comes last, only if anything expires.
// No stock value, no totals: nothing he cannot act on.
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Icon, ItemIcon } from '@/components/ui/Icon';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n';
import { api, ago, rupee, vibrate } from '@/lib/client';
import { pickImage } from '@/lib/media';
import { cropPhoto, daysUntil, nf, photoUrl, qtyText } from '@/lib/inventory';
import { stepFor } from './bits';

const DAY = 864e5;
const runningOut = (i) => i.qty <= 0 || (i.days_left != null && i.days_left <= 4) || (i.low_level != null && i.qty <= i.low_level);
const expiring = (i) => { const d = daysUntil(i.expiry); return d != null && d <= 20; };
const sleeping = (i) => i.qty > 0 && i.sold_30 === 0 && i.last_sold && Date.now() - new Date(i.last_sold) > 30 * DAY;
const fresh = (i) => i.is_new || Date.now() - new Date(i.updated_at) < 3 * DAY;

export function Shelf({ shop, version, onAdd, onChanged, focus }) {
  const { t, pick } = useT();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(null);
  const [bust, setBust] = useState({});
  const [gone, setGone] = useState({}); // removed, waiting out the 5-second undo

  const load = () => api(`shop/${shop.id}/inventory`).then(setData).catch((e) => toast({ title: t('error'), body: e.message, tone: 'bad' }));
  useEffect(() => { load(); }, [shop.id, version]); // eslint-disable-line react-hooks/exhaustive-deps

  const items = useMemo(() => (data?.items || []).filter((i) => !gone[i.item_id]), [data, gone]);
  const rows = useMemo(() => {
    const by = (f, sort) => items.filter(f).sort(sort);
    return [
      { k: 'bring', title: t('sh_bring'), sub: t('sh_bring_s'), list: by(runningOut, (a, b) => (a.qty > 0) - (b.qty > 0) || (a.days_left ?? 99) - (b.days_left ?? 99)) },
      { k: 'fast', title: t('sh_fast'), sub: t('sh_fast_s'), list: by((i) => i.sold_7 > 0, (a, b) => b.sold_7 - a.sold_7).slice(0, 10) },
      { k: 'new', title: t('sh_new'), sub: t('sh_new_s'), list: by(fresh, (a, b) => new Date(b.updated_at) - new Date(a.updated_at)).slice(0, 12) },
      { k: 'sleep', title: t('sh_sleep'), sub: t('sh_sleep_s'), list: by(sleeping, (a, b) => new Date(a.last_sold) - new Date(b.last_sold)) },
    ].filter((r) => r.list.length);
  }, [items, t]);
  const exp = useMemo(() => items.filter(expiring).sort((a, b) => daysUntil(a.expiry) - daysUntil(b.expiry)), [items]);
  const all = useMemo(() => {
    const s = q.trim().toLowerCase();
    return items.filter((i) => !s || i.name.toLowerCase().includes(s) || (i.name_kn || '').includes(s) || (i.brand || '').toLowerCase().includes(s))
      .sort((a, b) => (b.has_photo - a.has_photo) || a.name.localeCompare(b.name));
  }, [items, q]);

  // Saathi asked to show one item: open its sheet once the list is here
  useEffect(() => {
    if (!focus?.name || !data) return;
    const it = findItem(data.items, focus.name);
    if (it) setOpen(it);
  }, [focus, data]); // eslint-disable-line react-hooks/exhaustive-deps

  const changed = (id) => { setBust((b) => ({ ...b, [id]: Date.now() })); load(); onChanged?.(); };
  const removeItem = (it) => {
    setOpen(null); setGone((g) => ({ ...g, [it.item_id]: true })); vibrate(15);
    let undone = false;
    const timer = setTimeout(async () => {
      if (undone) return;
      try { await api('stock/remove', { method: 'POST', body: { shop_id: shop.id, item_id: it.item_id } }); load(); onChanged?.(); }
      catch (e) { setGone((g) => ({ ...g, [it.item_id]: false })); toast({ title: t('error'), body: e.message, tone: 'bad' }); }
    }, 5000);
    toast({ title: t('sh_removed', { item: pick(it.name, it.name_kn) }), body: t('sh_undo'), icon: 'Undo2', ms: 5000,
      onClick: () => { undone = true; clearTimeout(timer); setGone((g) => ({ ...g, [it.item_id]: false })); } });
  };

  return (
    <div className="pb-32">
      {/* the one thing you do on this screen most: put new stock on the shelf */}
      <div className="px-4 pt-1">
        <button onClick={() => onAdd()} className="flex h-[64px] w-full items-center gap-3 rounded-[22px] bg-pr px-4 text-left text-white shadow-pr active:scale-[.99]">
          <span className="grid h-11 w-11 place-items-center rounded-full bg-white/15"><Icon name="Camera" size={24} /></span>
          <span className="flex-1">
            <span className="block text-[17px] font-bold leading-tight">{t('iv_add')}</span>
            <span className="block text-[12.5px] text-white/75">{t('sh_add_s')}</span>
          </span>
          <Icon name="ChevronRight" size={20} className="text-white/70" />
        </button>
      </div>

      {!data ? (
        <div className="space-y-6 px-4 pt-6">{[0, 1].map((k) => <div key={k}><div className="h-5 w-40 animate-pulse rounded bg-d-2" /><div className="mt-3 flex gap-3">{[0, 1, 2].map((i) => <div key={i} className="h-[150px] w-[112px] animate-pulse rounded-[18px] bg-d-1" />)}</div></div>)}</div>
      ) : !items.length ? (
        <div className="px-8 pt-14 text-center text-[15px] text-fg-2">{t('iv_empty')}</div>
      ) : (
        <>
          {rows.map((r) => (
            <ShelfRow key={r.k} title={r.title} sub={r.sub} n={r.list.length}>
              {r.list.map((i) => <Card key={i.item_id} shopId={shop.id} i={i} v={bust[i.item_id]} kind={r.k} onClick={() => setOpen(i)} />)}
            </ShelfRow>
          ))}

          {/* people near the shop looked for these, and this shop does not keep them */}
          {data.wanted?.length > 0 && (
            <ShelfRow title={t('sh_wanted')} sub={t('sh_wanted_s')} n={data.wanted.length}>
              {data.wanted.map((w) => (
                <button key={w.item_id} onClick={() => onAdd()} className="w-[112px] shrink-0 text-left active:scale-[.97]">
                  <div className="grid aspect-square place-items-center overflow-hidden rounded-[18px] border-2 border-dashed border-black/15 bg-white">
                    <ItemIcon id={w.item_id} size={84} />
                  </div>
                  <div className="mt-1.5 line-clamp-2 text-[13px] font-semibold leading-tight">{pick(w.name, w.name_kn)}</div>
                  <div className="num mt-0.5 text-[12px] font-semibold text-pr-ink">{t('sh_asked_n', { n: w.asked })}</div>
                </button>
              ))}
            </ShelfRow>
          )}

          {/* everything, three to a shelf row, with search */}
          <div className="mt-7 px-4">
            <div className="flex items-end justify-between">
              <div className="text-[18px] font-bold">{t('sh_all')}</div>
              <div className="num text-[13px] text-fg-3">{t('iv_items', { n: items.length })}</div>
            </div>
            <div className="mt-2.5 flex h-12 items-center gap-2 rounded-2xl bg-d-1 px-3.5 ring-1 ring-black/[.06]">
              <Icon name="Search" size={18} className="text-fg-3" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('iv_search')} className="h-full min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-fg-3" />
              {q && <button onClick={() => setQ('')} aria-label={t('close')}><Icon name="X" size={17} className="text-fg-3" /></button>}
            </div>
          </div>
          <div className="mt-3 px-4">
            {chunk(all, 3).map((row, n) => (
              <div key={n} className="relative mb-5">
                <div className="relative z-[1] grid grid-cols-3 gap-2.5 px-1">
                  {row.map((i) => <Card key={i.item_id} shopId={shop.id} i={i} v={bust[i.item_id]} grid onClick={() => setOpen(i)} />)}
                </div>
                <Plank />
              </div>
            ))}
          </div>

          {exp.length > 0 && (
            <ShelfRow title={t('sh_exp')} sub={t('sh_exp_s')} n={exp.length}>
              {exp.map((i) => <Card key={i.item_id} shopId={shop.id} i={i} v={bust[i.item_id]} kind="exp" onClick={() => setOpen(i)} />)}
            </ShelfRow>
          )}
        </>
      )}

      <ItemSheet shop={shop} item={open} v={open && bust[open.item_id]} onClose={() => setOpen(null)} onChanged={changed} onRemove={removeItem} />
    </div>
  );
}

const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

/** the shelf board the products stand on */
function Plank() {
  return (
    <div aria-hidden className="pointer-events-none absolute inset-x-0 bottom-[46px] h-[14px]">
      <div className="h-[8px] rounded-[3px] bg-[#D5E3F0] shadow-[0_6px_10px_-4px_rgba(11,31,58,.35)]" />
      <div className="mx-1 h-[6px] rounded-b-[3px] bg-[#B9CCDF]" />
    </div>
  );
}

function ShelfRow({ title, sub, n, children }) {
  return (
    <section className="mt-7">
      <div className="flex items-end justify-between px-4">
        <div className="min-w-0">
          <div className="text-[18px] font-bold leading-tight">{title}</div>
          {sub && <div className="mt-0.5 text-[13px] text-fg-3">{sub}</div>}
        </div>
        {n > 3 && <span className="num shrink-0 text-[13px] font-semibold text-fg-3">{n}</span>}
      </div>
      <div className="relative mt-3">
        <div className="no-scrollbar relative z-[1] flex gap-3 overflow-x-auto px-4 pb-1">{children}</div>
        <div className="px-3"><Plank /></div>
      </div>
    </section>
  );
}

/** One product standing on the shelf: its photo, its name, and the one thing worth knowing about it right now. */
function Card({ shopId, i, v, kind, grid, onClick }) {
  const { t, pick } = useT();
  const [err, setErr] = useState(false);
  const out = i.qty <= 0;
  const note = out ? t('iv_k_finished')
    : kind === 'bring' ? (i.days_left != null ? t('sh_days_left', { d: nf(Math.max(1, Math.round(i.days_left))) }) : t('iv_left', { q: qtyText(i.qty, i.unit) }))
    : kind === 'fast' ? t('sh_sold_7', { q: qtyText(i.sold_7, i.unit) })
    : kind === 'sleep' ? t('sh_last_sold', { t: ago(i.last_sold, t) })
    : kind === 'exp' ? t('sh_exp_in', { d: daysUntil(i.expiry) })
    : i.asked > 0 ? t('sh_asked_n', { n: i.asked })
    : qtyText(i.qty, i.unit);
  const hot = out || kind === 'bring' || kind === 'exp';
  return (
    <button onClick={onClick} className={`${grid ? 'w-full' : 'w-[112px] shrink-0'} text-left active:scale-[.97] transition-transform`}>
      <div className={`relative grid aspect-square place-items-center overflow-hidden rounded-[18px] bg-white shadow-[0_2px_6px_rgba(11,31,58,.10)] ring-1 ring-black/[.05] ${out ? 'opacity-60 grayscale' : ''}`}>
        {i.has_photo && !err
          ? <img src={photoUrl(shopId, i.item_id, v)} alt="" loading="lazy" onError={() => setErr(true)} className="h-full w-full object-cover" />
          : <ItemIcon icon={i.icon} id={i.item_id} size={grid ? 76 : 84} />}
        {!out && <span className="num absolute bottom-1.5 right-1.5 rounded-full bg-pr/90 px-2 py-0.5 text-[11.5px] font-bold text-white">{qtyText(i.qty, i.unit)}</span>}
      </div>
      <div className="mt-1.5 line-clamp-1 text-[13px] font-semibold leading-tight">{pick(i.name, i.name_kn)}</div>
      <div className={`num mt-0.5 line-clamp-1 text-[12px] ${hot ? 'font-bold text-pr-ink' : 'text-fg-3'}`}>{note}</div>
    </button>
  );
}

/** One item: big photo with Change photo, how many and the price with − / +, Remove. Nothing else. */
function ItemSheet({ shop, item, v, onClose, onChanged, onRemove }) {
  const { t, pick } = useT();
  const toast = useToast();
  const [qty, setQty] = useState(null);
  const [price, setPrice] = useState(null);
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState(false);
  const [weight, setWeight] = useState(false);
  const scroller = useRef(null);
  useEffect(() => { setQty(item ? item.qty : null); setPrice(item ? item.price : null); setErr(false); setWeight(!!item?.per_kg); }, [item?.item_id]); // eslint-disable-line react-hooks/exhaustive-deps

  // the list behind must not move while this is open
  useEffect(() => {
    if (!item) return undefined;
    const b = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.body.style.overflow = b; };
  }, [item]);

  if (!item) return <AnimatePresence />;
  const per = item.unit === 'g' ? 'kg' : item.unit === 'ml' ? 'l' : null;
  const mul = per ? 1000 : 1;
  const pStep = (p) => (p * mul >= 500 ? 10 : p * mul >= 50 ? 5 : 1) / mul;
  const dirty = qty !== item.qty || price !== item.price;

  async function save() {
    setSaving(true);
    try {
      if (qty !== item.qty) await api('stock/confirm', { method: 'POST', body: { shop_id: shop.id, item_id: item.item_id, qty } });
      if (price !== item.price) await api('stock/edit', { method: 'POST', body: { shop_id: shop.id, item_id: item.item_id, price } });
      vibrate(15); onChanged(item.item_id); onClose();
      toast({ title: t('sh_saved'), icon: 'Check' });
    } catch (e) { toast({ title: t('error'), body: e.message, tone: 'bad' }); } finally { setSaving(false); }
  }
  async function photo() {
    try {
      const img = await pickImage({ capture: true });
      const sq = await cropPhoto(img, null, 320);
      await api('stock/edit', { method: 'POST', body: { shop_id: shop.id, item_id: item.item_id, photo: sq } });
      setErr(false); onChanged(item.item_id);
    } catch (e) { if (e.message !== 'cancel') toast({ title: t('error'), body: e.message, tone: 'bad' }); }
  }
  async function saveWeight(k, val) {
    try { await api('stock/edit', { method: 'POST', body: { shop_id: shop.id, item_id: item.item_id, [k]: val } }); onChanged(item.item_id); }
    catch (e) { toast({ title: t('error'), body: e.message, tone: 'bad' }); }
  }

  return (
    <AnimatePresence>
      <motion.div className="fixed inset-0 z-50 flex items-end justify-center bg-black/45" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
        onClick={onClose} onTouchMove={(e) => { if (!scroller.current?.contains(e.target)) e.preventDefault(); }}>
        <motion.div ref={scroller} initial={{ y: 80 }} animate={{ y: 0 }} exit={{ y: 80 }} transition={{ type: 'spring', damping: 28, stiffness: 320 }} onClick={(e) => e.stopPropagation()}
          className="max-h-[92dvh] w-full max-w-md overflow-y-auto overscroll-contain rounded-t-[28px] bg-d-bg px-4 pb-[max(18px,env(safe-area-inset-bottom))] pt-3">
          <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-black/10" />
          <div className="flex items-start gap-3">
            <div className="min-w-0 flex-1">
              <div className="text-[21px] font-bold leading-tight">{pick(item.name, item.name_kn)}</div>
              <div className="mt-0.5 text-[13px] text-fg-3">{[pick(item.name_kn, item.name), item.size].filter(Boolean).join(' · ')}</div>
            </div>
            <button onClick={onClose} aria-label={t('close')} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-d-2"><Icon name="X" size={18} /></button>
          </div>

          <div className="relative mt-3 overflow-hidden rounded-[22px] bg-white ring-1 ring-black/[.06]">
            <div className="grid aspect-[4/3] place-items-center">
              {item.has_photo && !err
                ? <img src={photoUrl(shop.id, item.item_id, v)} alt="" onError={() => setErr(true)} className="h-full w-full object-contain" />
                : <ItemIcon icon={item.icon} id={item.item_id} size={170} />}
            </div>
            <button onClick={photo} className="absolute bottom-3 right-3 flex h-11 items-center gap-2 rounded-full bg-pr px-4 text-[14.5px] font-bold text-white shadow-e2 active:scale-95">
              <Icon name="Camera" size={18} />{t(item.has_photo ? 'iv_change_photo' : 'iv_add_photo')}
            </button>
          </div>

          {/* what he would otherwise remember */}
          <div className="mt-3 flex flex-wrap gap-1.5 text-[13px]">
            {item.sold_7 > 0 && <Chip>{t('sh_sold_7', { q: qtyText(item.sold_7, item.unit) })}</Chip>}
            {item.days_left != null && item.qty > 0 && <Chip>{item.days_left > 60 ? t('iv_days_many') : t('sh_days_left', { d: nf(Math.max(1, Math.round(item.days_left))) })}</Chip>}
            {item.last_sold && <Chip>{t('sh_last_sold', { t: ago(item.last_sold, t) })}</Chip>}
            {item.asked > 0 && <Chip strong>{t('sh_asked_n', { n: item.asked })}</Chip>}
            {!shop.show_prices && <Chip>{t('sh_price_hidden')}</Chip>}
          </div>

          <Row label={t('sh_how_many')}>
            <Step value={qty} step={stepFor(item.unit)} onChange={setQty} text={qty <= 0 ? t('iv_out') : qtyText(qty, item.unit)} />
          </Row>
          {!item.per_kg && (
            <Row label={`${t('iv_sell')}${per ? ` / ${per}` : ''}`}>
              <Step value={price ?? 0} step={pStep(price ?? 0)} onChange={setPrice} text={price == null ? '—' : rupee(Math.round(price * mul * 100) / 100)}
                onType={(n) => setPrice(n / mul)} />
            </Row>
          )}

          {(shop.category === 'utensils' || item.per_kg) && (
            <div className="mt-3 rounded-[18px] bg-d-1 p-3 ring-1 ring-black/[.05]">
              <button onClick={() => setWeight((w) => !w)} className="flex w-full items-center justify-between text-[14.5px] font-semibold">
                {t('iv_by_weight')}<Icon name={weight ? 'ChevronUp' : 'ChevronDown'} size={16} className="text-fg-3" />
              </button>
              {weight && (
                <div className="mt-2 grid grid-cols-2 gap-2">
                  {[['per_kg', 'iv_per_kg'], ['piece_kg', 'iv_piece_kg']].map(([k, l]) => (
                    <label key={k} className="rounded-xl bg-d-2 px-3 py-2">
                      <div className="text-[11.5px] text-fg-3">{t(l)}</div>
                      <input type="number" inputMode="decimal" defaultValue={item[k] == null ? '' : +item[k]} placeholder="—"
                        onBlur={(e) => saveWeight(k, e.target.value === '' ? null : Number(e.target.value))}
                        className="num w-full bg-transparent text-[18px] font-semibold outline-none placeholder:text-fg-3" />
                    </label>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="mt-5 grid grid-cols-[auto_1fr] gap-2">
            <button onClick={() => onRemove(item)} className="flex h-14 items-center justify-center gap-2 rounded-[18px] bg-d-2 px-4 text-[15px] font-semibold text-fg active:bg-d-3">
              <Icon name="Trash2" size={19} />{t('sh_remove')}
            </button>
            <button onClick={dirty ? save : onClose} disabled={saving}
              className="flex h-14 items-center justify-center gap-2 rounded-[18px] bg-pr text-[16px] font-bold text-white shadow-pr disabled:opacity-60">
              {saving ? <Icon name="Loader2" size={20} className="animate-spin" /> : <Icon name="Check" size={20} strokeWidth={2.6} />}{dirty ? t('iv_save') : t('ok')}
            </button>
          </div>
        </motion.div>
      </motion.div>
    </AnimatePresence>
  );
}

const Chip = ({ children, strong }) => <span className={`rounded-full px-2.5 py-1 ${strong ? 'bg-sky-light font-semibold text-pr-ink' : 'bg-d-2 text-fg-2'}`}>{children}</span>;
const Row = ({ label, children }) => (
  <div className="mt-3 flex items-center justify-between gap-3 rounded-[18px] bg-d-1 px-4 py-2.5 ring-1 ring-black/[.05]">
    <span className="text-[15px] font-semibold">{label}</span>{children}
  </div>
);

/** − value + ; tapping the value lets you type it (only if you want to) */
function Step({ value, step, onChange, text, onType }) {
  const [typing, setTyping] = useState(false);
  const r = (x) => Math.max(0, Math.round(x * 1000) / 1000);
  return (
    <span className="flex items-center gap-1">
      <button onClick={() => { vibrate(6); onChange(r(value - step)); }} className="grid h-12 w-12 place-items-center rounded-full bg-d-2 text-[26px] font-bold active:bg-d-3">−</button>
      {typing ? (
        <input autoFocus type="number" inputMode="decimal" defaultValue={value || ''} onBlur={(e) => { setTyping(false); if (e.target.value !== '') (onType || onChange)(Number(e.target.value)); }}
          className="num h-12 w-[92px] rounded-xl bg-d-2 text-center text-[19px] font-bold outline-none" />
      ) : (
        <button onClick={() => setTyping(true)} className="num min-w-[92px] text-center text-[19px] font-bold">{text}</button>
      )}
      <button onClick={() => { vibrate(6); onChange(r(value + step)); }} className="grid h-12 w-12 place-items-center rounded-full bg-pr text-[26px] font-bold text-white active:opacity-80">+</button>
    </span>
  );
}

/** Best match for a spoken item name: exact, then every word found, then any word. */
export function findItem(items, name) {
  const q = String(name || '').toLowerCase().trim();
  if (!q) return null;
  const hay = (i) => `${i.name} ${i.name_kn || ''} ${i.brand || ''}`.toLowerCase();
  const words = q.split(/\s+/).filter((w) => w.length > 1);
  return items.find((i) => i.name.toLowerCase() === q || (i.name_kn || '') === name)
    || items.find((i) => words.every((w) => hay(i).includes(w)))
    || items.find((i) => words.some((w) => w.length > 2 && hay(i).includes(w))) || null;
}
