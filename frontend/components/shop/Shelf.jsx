'use client';
// The shop's shelf: two big cards per row, the shopkeeper's own photo first, how much is left,
// how many days that lasts. Items with no photo yet get a type card (big Kannada name), never a grey box.
import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Icon, ItemIcon } from '@/components/ui/Icon';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n';
import { api, ago, rupee, vibrate } from '@/lib/client';
import { pickImage } from '@/lib/media';
import { CountUp } from '@/components/ui/kit';
import { cropPhoto, daysUntil, duration, nf, photoUrl, priceText, qtyText, readSession } from '@/lib/inventory';

const isLow = (i) => i.qty > 0 && ((i.days_left != null && i.days_left <= 3) || (i.low_level != null && i.qty <= i.low_level));
const isExp = (i) => { const d = daysUntil(i.expiry); return d != null && d <= 20; };
const toCheck = (i) => i.qty > 0 && i.confidence < 0.75;

export function Shelf({ shop, version, onAdd, onChanged }) {
  const { t, pick, lang } = useT();
  const toast = useToast();
  const [rows, setRows] = useState(null);
  const [q, setQ] = useState('');
  const [f, setF] = useState('all');
  const [open, setOpen] = useState(null);
  const [bust, setBust] = useState({});

  const load = () => api(`shop/${shop.id}/inventory`).then(setRows).catch((e) => toast({ title: t('error'), body: e.message, tone: 'bad' }));
  useEffect(() => { load(); }, [shop.id, version]); // eslint-disable-line react-hooks/exhaustive-deps

  const counts = useMemo(() => rows ? { low: rows.filter((i) => isLow(i) || i.qty <= 0).length, exp: rows.filter(isExp).length, check: rows.filter(toCheck).length, new: rows.filter((i) => i.is_new).length } : {}, [rows]);
  const list = useMemo(() => {
    if (!rows) return [];
    const s = q.trim().toLowerCase();
    let r = rows.filter((i) => !s || i.name.toLowerCase().includes(s) || (i.name_kn || '').includes(s) || (i.brand || '').toLowerCase().includes(s));
    if (f === 'low') r = r.filter((i) => isLow(i) || i.qty <= 0);
    if (f === 'exp') r = r.filter(isExp);
    if (f === 'check') r = r.filter(toCheck);
    if (f === 'new') r = r.filter((i) => i.is_new);
    const rank = (i) => (i.qty <= 0 ? 0 : isLow(i) ? 1 : toCheck(i) ? 2 : 3);
    // photos first so the shelf looks like the real shop; then most recently touched
    return r.sort((a, b) => (f === 'all'
      ? (b.has_photo - a.has_photo) || new Date(b.updated_at) - new Date(a.updated_at)
      : rank(a) - rank(b) || (a.days_left ?? 99) - (b.days_left ?? 99)));
  }, [rows, q, f]);

  const session = typeof window !== 'undefined' ? readSession(shop.id) : null;
  const inStock = rows ? rows.filter((i) => i.qty > 0).length : 0;
  const photos = rows ? rows.filter((i) => i.has_photo).length : 0;
  const value = rows ? Math.round(rows.reduce((s, i) => s + Math.max(0, i.qty) * Number(i.cost_price ?? i.price ?? 0), 0)) : 0;
  const changed = (id) => { setBust((b) => ({ ...b, [id]: Date.now() })); load(); onChanged?.(); };

  return (
    <div className="pb-40">
      <div className="px-4">
        {/* the shelf in one card: what it is worth, and what needs you */}
        <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-1 rounded-[28px] bg-d-1 ring-1 ring-black/[.05] shadow-e1 p-5 text-fg">
          <div className="flex items-center justify-between text-[13px] font-semibold text-fg-3">
            <span>{t('sh_worth')}</span>
            <span>{rows ? t('iv_items', { n: inStock }) : ''}</span>
          </div>
          <div className="num mt-1.5 text-[46px] font-bold leading-none tracking-tight">{rows ? <>₹<CountUp value={value} /></> : '—'}</div>
          {session?.items > 0 && <div className="mt-1.5 text-[12.5px] text-fg-3">{t('sh_added_n_in', { n: session.items, h: duration(Math.max(session.ms, 60000), lang) })}</div>}
          <div className="mt-4 grid grid-cols-3 border-t border-black/[.07] pt-3">
            {[['low', 'iv_f_low', counts.low, true], ['exp', 'iv_f_exp', counts.exp, true], ['check', 'iv_f_check', counts.check]].map(([k, l, n, warn], i) => (
              <button key={k} onClick={() => setF(f === k ? 'all' : k)} className={`flex flex-col items-start text-left ${i ? 'border-l border-black/[.07] pl-3.5' : ''}`}>
                <span className="flex items-center gap-1.5">
                  <span className="num text-[24px] font-bold leading-none">{rows ? n || 0 : '–'}</span>
                  {warn && n > 0 && <span className="h-2 w-2 rounded-full bg-hot" />}
                </span>
                <span className={`mt-1 text-[12px] ${f === k ? 'font-semibold text-fg underline underline-offset-4' : 'text-fg-3'}`}>{t(l)}</span>
              </button>
            ))}
          </div>
        </motion.div>

        {rows && rows.length > 0 && photos < rows.length && (
          <button onClick={() => onAdd('shelf')} className="mt-3 flex w-full items-center gap-3.5 rounded-[24px] bg-d-1 p-4 text-left ring-1 ring-black/[.05] active:opacity-70">
            <div className="relative grid h-12 w-12 shrink-0 place-items-center">
              <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90"><circle cx="18" cy="18" r="15.5" fill="none" stroke="#E4E1DA" strokeWidth="3" /><circle cx="18" cy="18" r="15.5" fill="none" stroke="#0B1F3A" strokeWidth="3" strokeLinecap="round" strokeDasharray={`${Math.max(2, (photos / rows.length) * 97.4)} 97.4`} /></svg>
              <Icon name="Camera" size={18} />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[15px] font-semibold">{t('sh_photo_title')}</div>
              <div className="num mt-0.5 text-[12.5px] text-fg-3">{t('sh_photo_sub', { a: photos, b: rows.length })}</div>
            </div>
            <Icon name="ChevronRight" size={18} className="text-fg-3" />
          </button>
        )}

        <div className="mt-4 flex h-12 items-center gap-2 rounded-2xl bg-d-1 px-3.5 ring-1 ring-black/[.06]">
          <Icon name="Search" size={18} className="text-fg-3" />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('iv_search')} className="h-full min-w-0 flex-1 bg-transparent text-[15px] text-fg outline-none placeholder:text-fg-3" />
          {q && <button onClick={() => setQ('')}><Icon name="X" size={17} className="text-fg-3" /></button>}
        </div>
      </div>

      <div className="no-scrollbar sticky top-[66px] z-10 mt-3 flex gap-2 overflow-x-auto bg-d-bg/90 px-4 py-2.5 backdrop-blur-xl">
        {[['all', 'iv_f_all'], ['low', 'iv_f_low', counts.low], ['exp', 'iv_f_exp', counts.exp], ['check', 'iv_f_check', counts.check], ['new', 'iv_f_new', counts.new]].map(([k, l, n]) => (
          <button key={k} onClick={() => setF(k)} className={`flex h-9 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium transition ${f === k ? 'bg-pr text-white' : 'bg-d-1 text-fg-2 ring-1 ring-black/[.06]'}`}>
            {t(l)}{n ? <span className={`num text-[12px] ${f === k ? 'text-d-4' : k === 'low' ? 'text-hot' : 'text-fg-3'}`}>{n}</span> : null}
          </button>
        ))}
      </div>

      {!rows ? (
        <div className="grid grid-cols-2 gap-3 px-4 pt-2">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="aspect-[4/5] animate-pulse rounded-[20px] bg-d-1" />)}</div>
      ) : !rows.length ? (
        <button onClick={() => onAdd()} className="dcard mx-4 mt-6 flex w-[calc(100%-2rem)] flex-col items-center px-6 py-12 text-center press">
          <Icon name="Camera" size={30} /><div className="mt-3 text-[16px] font-semibold">{t('iv_empty')}</div>
        </button>
      ) : (
        <div className="grid grid-cols-2 gap-3 px-4 pt-2">
          {list.map((i, n) => (
            <motion.button key={i.item_id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(n, 10) * 0.025 }} onClick={() => setOpen(i)}
              className="flex flex-col overflow-hidden rounded-[22px] bg-d-1 text-left ring-1 ring-black/[.05] active:scale-[.98] transition-transform">
              <Visual shopId={shop.id} item={i} v={bust[i.item_id]} pick={pick} lang={lang} />
              <div className="flex flex-1 flex-col p-3 pt-2.5">
                <div className="line-clamp-1 text-[14px] font-semibold">{pick(i.name, i.name_kn)}</div>
                <div className="mt-0.5 flex items-baseline justify-between gap-2">
                  <span className={`num text-[20px] font-semibold leading-tight ${i.qty <= 0 ? 'text-hot' : ''}`}>{i.qty <= 0 ? t('iv_out') : qtyText(i.qty, i.unit)}</span>
                  {i.per_kg ? <span className="num text-[12px] text-fg-3">{rupee(i.per_kg)}/{t('u_kg')}</span> : i.price != null && <span className="num text-[12px] text-fg-3">{priceText(i.price, i.unit)}</span>}
                </div>
                <Lasts i={i} t={t} />
              </div>
            </motion.button>
          ))}
        </div>
      )}

      <div className="fixed inset-x-0 bottom-[78px] z-30 mx-auto max-w-md px-4">
        <button onClick={() => onAdd()} className="dbtn-white h-14 w-full text-[16px] shadow-[0_10px_30px_rgba(17,19,24,.14)]"><Icon name="Camera" size={20} />{t('iv_add')}</button>
      </div>

      <ItemSheet shop={shop} item={open} v={open && bust[open.item_id]} onClose={() => setOpen(null)} onChanged={changed} />
    </div>
  );
}

/** Photo if the shopkeeper took one; otherwise the item's name set large, like a shop label. */
function Visual({ shopId, item, v, pick, lang, big }) {
  const [err, setErr] = useState(false);
  const show = item.has_photo && !err;
  const label = pick(item.name, item.name_kn);
  const other = lang === 'kn' ? item.name : item.name_kn;
  return (
    <div className={`relative overflow-hidden ${big ? 'aspect-square rounded-[22px]' : 'aspect-[4/3]'} ${show ? 'bg-d-2' : 'bg-d-2'}`}>
      {show ? (
        <img src={photoUrl(shopId, item.item_id, v)} alt="" loading="lazy" onError={() => setErr(true)} className="h-full w-full object-cover" />
      ) : (
        <div className="grid h-full place-items-center">
          <ItemIcon icon={item.icon || 'Package'} size={big ? 120 : 78} />
          {big && <div className="sr-only">{label}{other ? ` · ${other}` : ''}</div>}
        </div>
      )}
      {item.qty > 0 && item.confidence < 0.75 && <span className="absolute right-2.5 top-2.5 rounded-full bg-fg px-2 py-0.5 text-[10.5px] font-bold text-d-bg">{lang === 'kn' ? 'ನೋಡಿ' : 'Check'}</span>}
      {isExp(item) && <span className="num absolute bottom-2 left-2 rounded-full bg-hot px-2 py-0.5 text-[10.5px] font-semibold text-white">{daysUntil(item.expiry)}d</span>}
    </div>
  );
}

/** how long it lasts: full bar at 14+ days, red at 3 days or less */
function Lasts({ i, t }) {
  if (i.qty <= 0) return <div className="mt-2 h-[3px] rounded-full bg-hot" />;
  if (i.days_left == null) return <div className="mt-2 text-[11px] text-fg-3">{t('iv_not_selling')}</div>;
  const low = isLow(i);
  const pct = Math.max(6, Math.min(100, (i.days_left / 14) * 100));
  return (
    <div className="mt-2">
      <div className="h-[3px] overflow-hidden rounded-full bg-d-3"><div className={`h-full rounded-full ${low ? 'bg-hot' : 'bg-fg'}`} style={{ width: `${pct}%` }} /></div>
      <div className={`num mt-1.5 text-[11px] ${low ? 'text-hot' : 'text-fg-3'}`}>{i.days_left > 60 ? t('iv_days_many') : t('iv_days', { d: nf(Math.round(i.days_left)) })}</div>
    </div>
  );
}

function ItemSheet({ shop, item, v, onClose, onChanged }) {
  const { t, pick, lang } = useT();
  const toast = useToast();
  const [count, setCount] = useState(null);
  const [edit, setEdit] = useState(null);
  const [done, setDone] = useState(null);
  useEffect(() => { setCount(null); setEdit(null); setDone(null); }, [item?.item_id]);
  // g / ml items are priced per kg / l on screen
  const per = item?.unit === 'g' ? 'kg' : item?.unit === 'ml' ? 'l' : null;
  const mul = per ? 1000 : 1;

  async function confirm(qty) {
    try {
      await api('stock/confirm', { method: 'POST', body: { shop_id: shop.id, item_id: item.item_id, qty } });
      vibrate(15); setDone(qty === 0 ? 'out' : 'ok'); setCount(null); onChanged(item.item_id);
    } catch (e) { toast({ title: t('error'), body: e.message, tone: 'bad' }); }
  }
  async function savePrice() {
    try {
      await api('stock/edit', { method: 'POST', body: { shop_id: shop.id, item_id: item.item_id, ...edit } });
      setEdit(null); onChanged(item.item_id); toast({ title: '✓' });
    } catch (e) { toast({ title: t('error'), body: e.message, tone: 'bad' }); }
  }
  async function photo() {
    try {
      const img = await pickImage({ capture: true });
      const sq = await cropPhoto(img, null, 320);
      await api('stock/edit', { method: 'POST', body: { shop_id: shop.id, item_id: item.item_id, photo: sq } });
      onChanged(item.item_id);
    } catch (e) { if (e.message !== 'cancel') toast({ title: t('error'), body: e.message, tone: 'bad' }); }
  }

  return (
    <AnimatePresence>
      {item && (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div initial={{ y: 80 }} animate={{ y: 0 }} exit={{ y: 80 }} transition={{ type: 'spring', damping: 28, stiffness: 320 }} onClick={(e) => e.stopPropagation()}
            className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-d-1 p-4 pb-[max(20px,env(safe-area-inset-bottom))] ring-1 ring-black/[.06]">
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-d-4" />
            <div className="flex gap-4">
              <div className="w-[40%] shrink-0">
                <Visual shopId={shop.id} item={item} v={v} pick={pick} lang={lang} big />
                <button onClick={photo} className="dbtn-dark mt-2 h-9 w-full text-[12.5px]"><Icon name="Camera" size={14} />{t(item.has_photo ? 'iv_change_photo' : 'iv_add_photo')}</button>
              </div>
              <div className="min-w-0 flex-1">
                <div className="text-[20px] font-semibold leading-tight">{pick(item.name, item.name_kn)}</div>
                <div className="mt-0.5 text-[13px] text-fg-3">{pick(item.name_kn, item.name)}{item.size ? ` · ${item.size}` : ''}</div>
                <div className={`num mt-4 text-[38px] font-semibold leading-none tracking-tight ${item.qty <= 0 ? 'text-hot' : ''}`}>{item.qty <= 0 ? t('iv_out') : qtyText(item.qty, item.unit)}</div>
                <div className="mt-2 text-[13px] text-fg-2">
                  {item.days_left != null ? <>{item.days_left > 60 ? t('iv_days_many') : t('iv_days', { d: nf(Math.round(item.days_left)) })} · {t('iv_sells_day', { q: qtyText(item.per_day, item.unit) })}</> : t('iv_not_selling')}
                </div>
                {item.expiry && <div className={`mt-1 text-[13px] ${isExp(item) ? 'text-hot' : 'text-fg-2'}`}>{t('iv_expiry')}: {new Date(item.expiry + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })}</div>}
              </div>
            </div>

            {/* what nearby customers see: the data loop, made visible */}
            <div className="mt-5 rounded-[20px] bg-d-2 p-4">
              <div className="kick">{t('iv_customers_see')}</div>
              <div className="mt-2 flex items-center gap-2.5">
                <span className={`h-2.5 w-2.5 rounded-full ${done === 'out' || item.qty <= 0 ? 'bg-hot' : item.confidence >= 0.75 || done === 'ok' ? 'livedot bg-fg' : 'border border-fg-3'}`} />
                <span className="text-[15.5px] font-semibold">{done === 'out' || item.qty <= 0 ? t('iv_out') : item.confidence >= 0.75 || done === 'ok' ? t('iv_avail') : t('iv_avail_unsure')}</span>
                <span className="ml-auto text-[12px] text-fg-3">{done ? t('iv_checked', { t: ago(new Date().toISOString(), t) }) : item.confirmed_at && t('iv_checked', { t: ago(item.confirmed_at, t) })}</span>
              </div>
              {!shop.show_prices && <div className="mt-1.5 text-[12px] text-fg-3">{t('sh_price_hidden')}</div>}
              {done ? (
                <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="mt-3 text-[13px] text-fg-2">{done === 'out' ? t('iv_seen_out') : t('iv_seen')}</motion.div>
              ) : count !== null ? (
                <div className="mt-3 flex gap-2">
                  <input autoFocus type="number" inputMode="decimal" value={count} onChange={(e) => setCount(e.target.value)} placeholder={item.unit} className="num h-12 min-w-0 flex-1 rounded-2xl bg-d-3 px-4 text-[20px] font-semibold text-fg outline-none ring-1 ring-black/[.08]" />
                  <button onClick={() => count !== '' && confirm(Number(count))} className="dbtn-white h-12 px-5 text-[15px]">{t('iv_save')}</button>
                </div>
              ) : (
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <button onClick={() => confirm(null)} disabled={item.qty <= 0} className="dbtn-white h-11 text-[13px]">{t('iv_yes')}</button>
                  <button onClick={() => setCount('')} className="dbtn h-11 bg-d-3 text-[13px] text-fg">{t('iv_count')}</button>
                  <button onClick={() => confirm(0)} className="dbtn h-11 bg-d-3 text-[13px] text-hot">{t('iv_none')}</button>
                </div>
              )}
            </div>

            <div className="mt-3 grid grid-cols-3 gap-2">
              {[['price', 'iv_sell'], ['cost_price', 'iv_cost'], ['mrp', 'iv_mrp']].map(([k, l]) => (
                <label key={k} className="rounded-2xl bg-d-2 px-3 py-2.5">
                  <div className="text-[11.5px] text-fg-3">{t(l)}{per ? ` /${per}` : ''}</div>
                  <input type="number" inputMode="decimal" defaultValue={item[k] == null ? '' : +(item[k] * mul).toFixed(2)} key={`${item.item_id}${k}${item[k]}`} placeholder="—"
                    onChange={(e) => setEdit((x) => ({ ...(x || {}), [k]: e.target.value === '' ? null : Number(e.target.value) / mul }))}
                    className="num w-full bg-transparent text-[19px] font-semibold text-fg outline-none placeholder:text-fg-3" />
                </label>
              ))}
            </div>
            {/* sold by weight: the piece is weighed and billed at this rate (copper, brass, aluminium vessels) */}
            {!per && (
              <div className="mt-2 rounded-2xl bg-d-2 px-3 py-2.5">
                <div className="text-[12.5px] font-semibold text-fg-2">{t('iv_by_weight')}</div>
                <div className="mt-1.5 grid grid-cols-2 gap-2">
                  {[['per_kg', 'iv_per_kg'], ['piece_kg', 'iv_piece_kg']].map(([k, l]) => (
                    <label key={k} className="rounded-xl bg-d-1 px-3 py-2">
                      <div className="text-[11.5px] text-fg-3">{t(l)}</div>
                      <input type="number" inputMode="decimal" defaultValue={item[k] == null ? '' : +item[k]} key={`${item.item_id}${k}${item[k]}`} placeholder="—"
                        onChange={(e) => setEdit((x) => ({ ...(x || {}), [k]: e.target.value === '' ? null : Number(e.target.value) }))}
                        className="num w-full bg-transparent text-[18px] font-semibold text-fg outline-none placeholder:text-fg-3" />
                    </label>
                  ))}
                </div>
                {item.per_kg && item.piece_kg ? <div className="num mt-1.5 text-[12px] text-fg-3">{t('iv_piece_about', { a: rupee(Math.round(item.per_kg * item.piece_kg)) })}</div> : null}
              </div>
            )}
            {item.price != null && item.cost_price != null && item.price > 0 && (
              <div className="num mt-2 px-1 text-[12.5px] text-fg-3">{t('sh_margin')} {priceText(item.price - item.cost_price, item.unit)}{['g', 'ml'].includes(item.unit) ? '' : ` / ${item.unit}`} · {Math.round(((item.price - item.cost_price) / item.price) * 100)}%</div>
            )}
            {edit && <button onClick={savePrice} className="dbtn-white mt-3 h-12 w-full text-[15px]">{t('iv_save')}</button>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
