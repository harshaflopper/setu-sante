'use client';
// Customer home (ink and warm white, no map). Only what a villager can act on:
// 1. Ask card: big "tap and say it", photo, type. A live example rotates through things that are in stock nearby
//    ("Where do I get sugar?" -> "4 shops have it · 1 min walk"), so the example is also a real answer.
// 2. Your asks: what you looked for and nobody had, what the shops were told, and the moment a shop near you stocks it
//    the row turns into "Go". This is the customer's half of the data loop.
// 3. What you can get around here: a picture shelf by group, each picture with how many shops have it right now.
// 4. Shops by ring (your village, next village, town) with open/closed and a Call button.
// No stats about other people (who searched, who couldn't find): a customer can't act on those.
// Once the ask card scrolls away a small dock (say / photo / type) floats at the bottom.
import { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion';
import Link from 'next/link';
import { Icon, ItemIcon } from '@/components/ui/Icon';
import { hasArt } from '@/components/ui/ItemArt';
import { useT } from '@/lib/i18n';
import { ago, dist, isOpen, travel } from '@/lib/client';
import { CATEGORY, ITEM_CATS } from '@/lib/places';

const PREFER = ['sugar', 'paracetamol-650', 'pvc-elbow', 'led-bulb-9w', 'milk', 'urea', 'mosquito-coil', 'toor-dal', 'ors'];
// everyday order inside each shelf group, after what people here actually searched for
const STAPLE = ['rice-sona-masoori', 'sugar', 'toor-dal', 'sunflower-oil', 'salt', 'atta-wheat', 'ragi', 'jaggery', 'tea-powder', 'coffee-powder',
  'milk', 'curd', 'eggs', 'bread', 'parle-g', 'maggi', 'bath-soap', 'toothpaste', 'coconut-oil', 'detergent-bar', 'mosquito-coil', 'agarbatti',
  'matchbox', 'paracetamol-650', 'ors', 'band-aid', 'urea', 'dap', 'pesticide', 'pvc-elbow', 'pvc-pipe-half', 'led-bulb-9w', 'switch', 'wire-1-5sqmm', 'notebook', 'pen'];
const stapleRank = new Map(STAPLE.map((s, i) => [s, i]));
const rise = (i) => ({ initial: { opacity: 0, y: 14 }, animate: { opacity: 1, y: 0 }, transition: { delay: 0.05 + i * 0.06, duration: 0.45, ease: [0.2, 0.7, 0.2, 1] } });

export function Home({ place, shops, items, heat, trending, me, onSearch, onItem, onVoice, onPhoto, onShop, onGo, onAsk, onMap }) {
  const { t, pick } = useT();
  const reduce = useReducedMotion();
  const askRef = useRef(null);
  const inputRef = useRef(null);
  const [q, setQ] = useState('');
  const [typing, setTyping] = useState(false);
  const [dock, setDock] = useState(false);

  // the ask card's examples: what people here look for, that some shop nearby has
  const examples = useMemo(() => {
    const avail = items.filter((i) => i.shops > 0 && hasArt(i.icon));
    const byName = new Map(avail.map((i) => [i.name, i]));
    const bySlug = new Map(avail.map((i) => [i.slug, i]));
    const seen = new Set();
    const list = [...trending.map((x) => byName.get(x.name)), ...PREFER.map((s) => bySlug.get(s))].filter((i) => i && !seen.has(i.id) && seen.add(i.id));
    // things you can get in your own village first: that is the promise ("go straight there")
    return [...list.filter((i) => i.nearest_m < 1500), ...list.filter((i) => !(i.nearest_m < 1500))].slice(0, 7);
  }, [items, trending]);
  const [ex, setEx] = useState(0);
  useEffect(() => {
    if (reduce || typing || examples.length < 2) return;
    const id = setInterval(() => setEx((e) => (e + 1) % examples.length), 3400);
    return () => clearInterval(id);
  }, [examples.length, reduce, typing]);
  const cur = examples[ex % Math.max(1, examples.length)];

  // the dock shows once the ask card has scrolled away
  useEffect(() => {
    const el = askRef.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver(([e]) => setDock(!e.isIntersecting), { rootMargin: '-72px 0px 0px 0px', threshold: 0 });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  function submit(e) {
    e.preventDefault();
    const v = q.trim();
    if (v) { inputRef.current?.blur(); onSearch(v); }
  }
  function typeNow() {
    askRef.current?.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'center' });
    setTimeout(() => inputRef.current?.focus(), reduce ? 0 : 380);
  }

  return (
    <div className="relative px-4 pb-28">
      {/* Monsoon Sky band behind the question (theme chosen by the user, 2026-12-11) */}
      <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[210px] rounded-b-[40px] bg-sky-light" />
      {/* the one question */}
      <motion.div {...rise(0)} className="relative pt-4">
        <div className="flex items-center gap-2 text-[12.5px] font-medium text-fg-3">
          <span className="livedot h-1.5 w-1.5 rounded-full bg-ok" />
          {t('h_live_n', { n: shops.length, place: pick(place.name, place.name_kn) })}
        </div>
        <h1 className="mt-1.5 font-serifkn text-[44px] font-black leading-[1.02] tracking-tight">{t('cu_title')}</h1>
      </motion.div>

      {/* ask card */}
      <motion.section {...rise(1)} ref={askRef} className="relative mt-4 overflow-hidden rounded-[30px] bg-d-1 ring-1 ring-black/[.05] shadow-e1 text-fg ">
        <button onClick={() => cur ? onItem(cur) : onSearch('Sugar', pick('Sugar', 'ಸಕ್ಕರೆ'))} className="flex w-full items-center gap-3 px-5 pt-5 text-left">
          <div className="min-w-0 flex-1">
            <div className="text-[11px] font-semibold uppercase tracking-[.1em] text-fg-3">{t('h_try')}</div>
            <AnimatePresence mode="wait" initial={false}>
              <motion.div key={cur?.id || 'eg'} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.3, ease: [0.2, 0.7, 0.2, 1] }}>
                <div className="mt-1.5 font-serifkn text-[23px] font-bold leading-[1.2]">{t('h_ask_q', { item: cur ? pick(cur.name, cur.name_kn) : pick('sugar', 'ಸಕ್ಕರೆ') })}</div>
                {cur ? (
                  <div className="mt-2.5 flex items-start gap-2">
                    <span className="mt-px grid h-5 w-5 shrink-0 place-items-center rounded-full bg-pr text-white"><Icon name="Check" size={12} strokeWidth={3.2} /></span>
                    <span className="min-w-0">
                      <span className="block text-[14px] font-semibold leading-tight">{t(cur.shops === 1 ? 'h_has1' : 'h_has', { n: cur.shops })}</span>
                      <span className="mt-0.5 block truncate text-[12.5px] text-fg-3">{t('h_nearest', { d: dist(cur.nearest_m, t), w: travel(cur.nearest_m, t) })}</span>
                    </span>
                  </div>
                ) : <div className="mt-2.5 h-[38px]" />}
              </motion.div>
            </AnimatePresence>
          </div>
          <div className="relative h-[88px] w-[88px] shrink-0">
            <AnimatePresence initial={false}>
              <motion.div key={cur?.id || 'eg'} className="absolute inset-0 grid place-items-center rounded-[26px] bg-d-bg"
                initial={{ opacity: 0, scale: 0.7, rotate: -6 }} animate={{ opacity: 1, scale: 1, rotate: 0 }} exit={{ opacity: 0, scale: 0.85, rotate: 6 }}
                transition={{ type: 'spring', damping: 18, stiffness: 240 }}>
                <ItemIcon icon={cur?.icon || 'art:sugar'} id={cur?.id} size={74} />
              </motion.div>
            </AnimatePresence>
          </div>
        </button>
        {examples.length > 1 && (
          <div className="mt-3 flex gap-1 px-5">
            {examples.map((e, i) => <span key={e.id} className={`h-[3px] rounded-full transition-all duration-500 ${i === ex ? 'w-5 bg-pr' : 'w-2 bg-fg/15'}`} />)}
          </div>
        )}

        <div className="p-3 pt-4">
          <motion.button whileTap={{ scale: 0.97 }} onClick={onVoice} className="flex h-[70px] w-full items-center gap-3.5 rounded-full bg-pr pl-2 pr-5 text-left text-white">
            <span className="relative grid h-[54px] w-[54px] shrink-0 place-items-center rounded-full bg-white/20 text-white">
              <span className="absolute inset-0 rounded-full border-2 border-white/50 motion-safe:animate-halo" />
              <Icon name="Mic" size={25} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[19px] font-semibold leading-tight">{t('cu_speak')}</span>
              <span className="mt-0.5 block truncate text-[12px] text-white/80">{t('h_speak_s')}</span>
            </span>
            <span className="flex h-5 items-center gap-[3px]" aria-hidden>
              {[0, 0.25, 0.5, 0.15].map((d, i) => <span key={i} className="h-full w-[3px] origin-center rounded-full bg-white/80 motion-safe:animate-eq" style={{ animationDelay: `${d}s` }} />)}
            </span>
          </motion.button>
          <div className="mt-2 flex gap-2">
            <AnimatePresence initial={false}>
              {!typing && (
                <motion.button key="photo" onClick={onPhoto} initial={{ opacity: 0, width: 0 }} animate={{ opacity: 1, width: 'auto' }} exit={{ opacity: 0, width: 0 }}
                  className="flex h-12 shrink-0 items-center gap-2 overflow-hidden whitespace-nowrap rounded-full bg-d-2 px-4 text-[14.5px] font-semibold active:bg-d-3">
                  <Icon name="Camera" size={18} />{t('h_photo')}
                </motion.button>
              )}
            </AnimatePresence>
            <form onSubmit={submit} className="flex h-12 min-w-0 flex-1 items-center gap-2 rounded-full bg-d-2 pl-4 pr-1.5 transition-colors focus-within:bg-d-3">
              <Icon name="Search" size={17} className="shrink-0 text-fg-3" />
              <input data-ask ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)} onFocus={() => setTyping(true)} onBlur={() => setTimeout(() => setTyping(false), 120)}
                placeholder={t('h_type')} enterKeyHint="search" aria-label={t('h_type')}
                className="h-full min-w-0 flex-1 bg-transparent text-[15.5px] text-fg outline-none placeholder:text-fg-3" />
              {q.trim() && <button className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-pr text-white"><Icon name="ArrowRight" size={17} /></button>}
            </form>
          </div>
        </div>
      </motion.section>

      <YourAsks me={me} onItem={onItem} onShop={onShop} onGo={onGo} onAsk={onAsk} />

      <Shelf items={items} trending={trending} heat={heat} onItem={onItem} />

      <ShopRings shops={shops} onShop={onShop} onMap={onMap} />

      <Link href="/shop" className="mt-10 flex items-center justify-center gap-2 text-[13.5px] text-fg-3">
        <Icon name="Store" size={16} />{t('i_am_shop')}<Icon name="ArrowRight" size={14} />
      </Link>

      {/* floating dock once the ask card is out of view */}
      <div className="pointer-events-none sticky bottom-0 z-20 h-0">
        <AnimatePresence>
          {dock && (
            <motion.div initial={{ y: 96, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 96, opacity: 0 }} transition={{ type: 'spring', damping: 24, stiffness: 300 }}
              className="pointer-events-auto absolute inset-x-0 bottom-[max(16px,env(safe-area-inset-bottom))] mx-auto flex w-max items-center gap-1.5 rounded-full bg-d-1 p-1.5 text-fg ring-1 ring-black/[.06] shadow-e3">
              <motion.button whileTap={{ scale: 0.95 }} onClick={onVoice} className="flex h-12 items-center gap-2.5 rounded-full bg-pr pl-1.5 pr-5 text-white">
                <span className="grid h-9 w-9 place-items-center rounded-full bg-white/20 text-white"><Icon name="Mic" size={18} /></span>
                <span className="text-[15.5px] font-semibold">{t('h_say')}</span>
              </motion.button>
              <button onClick={onPhoto} aria-label={t('h_photo')} className="grid h-12 w-12 place-items-center rounded-full bg-d-2 active:bg-d-3"><Icon name="Camera" size={19} /></button>
              <button onClick={typeNow} aria-label={t('h_type')} className="grid h-12 w-12 place-items-center rounded-full bg-white/10 active:bg-white/20"><Icon name="Search" size={19} /></button>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}

/** What this phone looked for and could not find, and what happened since: the customer's half of the loop.
 *  You looked, nobody had it, the shops were told; the day a shop near you stocks it, the row turns into "Go". */
function YourAsks({ me, onItem, onShop, onGo, onAsk }) {
  const { t, pick } = useT();
  const [asking, setAsking] = useState(null);
  const list = useMemo(() => {
    const now = Date.now(), WEEK = 7 * 864e5;
    const by = new Map(); // one row per item, the most useful state wins
    const put = (v) => { const cur = by.get(v.item.id); if (!cur || v.rank < cur.rank) by.set(v.item.id, v); };
    for (const v of me?.reservations || []) {
      if (!v?.item || (v.expires_at && new Date(v.expires_at) < now)) continue;
      if (v.status === 'accepted') put({ rank: 0, kind: 'kept', item: v.item, shop: v.shop, at: v.created_at });
      else if (v.status === 'pending') put({ rank: 3, kind: 'resv', item: v.item, shop: v.shop, at: v.created_at });
    }
    for (const r of me?.requests || []) {
      if (!r?.item || now - new Date(r.fulfilled_at || r.created_at) > WEEK) continue;
      if (r.status === 'fulfilled' && r.shop) put({ rank: 1, kind: 'came', item: r.item, shop: r.shop, at: r.fulfilled_at });
      else if (r.status === 'open') put({ rank: 4, kind: 'told', item: r.item, at: r.created_at });
    }
    for (const m of me?.misses || []) {
      if (m.shop) put({ rank: 2, kind: 'here', item: m.item, shop: m.shop, dist: m.dist, at: m.at });
      else put({ rank: 5, kind: 'none', item: m.item, at: m.at });
    }
    return [...by.values()].sort((a, b) => a.rank - b.rank || new Date(b.at) - new Date(a.at)).slice(0, 5);
  }, [me]);
  if (!list.length) return null;

  async function ask(it) {
    setAsking(it.id);
    try { await onAsk(it); } finally { setAsking(null); }
  }
  const HEAD = { kept: 'ya_kept', came: 'ya_came', here: 'ya_here', resv: 'ya_resv', told: 'ya_told', none: 'ya_none' };

  return (
    <section className="mt-8">
      <h2 className="text-[20px] font-bold leading-tight">{t('h_yours')}</h2>
      <div className="mt-0.5 text-[12.5px] text-fg-3">{t('ya_sub')}</div>
      <div className="mt-3 overflow-hidden rounded-[24px] bg-d-1 ring-1 ring-black/[.05]">
        <AnimatePresence initial={false}>
          {list.map((a) => {
            const good = a.kind === 'kept' || a.kind === 'came' || a.kind === 'here';
            const shop = pick(a.shop?.name, a.shop?.name_kn);
            return (
              <motion.div layout key={a.item.id} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="flex items-center gap-3 border-t border-black/[.05] px-3 py-3 first:border-0">
                <button onClick={() => (a.shop ? onShop(a.shop, a.item) : onItem(a.item))} className="flex min-w-0 flex-1 items-center gap-3 text-left active:opacity-70">
                  <span className="relative grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-d-2">
                    <ItemIcon icon={a.item.icon} id={a.item.id} size={46} />
                    {good && <span className="absolute -bottom-1 -right-1 grid h-[22px] w-[22px] place-items-center rounded-full bg-pr text-white ring-2 ring-d-1"><Icon name="Check" size={12} strokeWidth={3.4} /></span>}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15.5px] font-bold leading-tight">{pick(a.item.name, a.item.name_kn)}</span>
                    <span className={`mt-1 block truncate text-[13px] font-semibold leading-tight ${good ? 'text-fg' : a.kind === 'none' ? 'text-hot' : 'text-fg-2'}`}>
                      {t(HEAD[a.kind])}{a.kind === 'here' && a.dist != null ? ` · ${dist(a.dist, t)}` : ''}
                    </span>
                    <span className="mt-0.5 block truncate text-[12px] text-fg-3">
                      {shop || (a.kind === 'none' ? t('ya_when', { ago: ago(a.at, t) }) : t('ya_tell'))}
                    </span>
                  </span>
                </button>
                {good && a.shop?.lat != null ? (
                  <button onClick={() => onGo(a.shop)} className="flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-pr pl-3.5 pr-4 text-[14px] font-bold text-white active:opacity-90">
                    <Icon name="Navigation" size={15} />{t('go')}
                  </button>
                ) : a.kind === 'none' ? (
                  <button onClick={() => ask(a.item)} disabled={asking === a.item.id}
                    className="flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-d-1 pl-3 pr-3.5 text-[13.5px] font-bold ring-1 ring-black/[.14] active:bg-d-2 disabled:opacity-60">
                    {asking === a.item.id ? <Icon name="Loader2" size={15} className="animate-spin" /> : <Icon name="BellRing" size={15} />}{t('ya_ask')}
                  </button>
                ) : <Icon name="ChevronRight" size={18} className="shrink-0 text-fg-3" />}
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </section>
  );
}

/** Picture shelf: every item by group, with how many shops around have it right now. */
function Shelf({ items, heat, onItem }) {
  const { t, pick } = useT();
  const pop = useMemo(() => { const m = new Map(); for (const h of heat) if (h.item?.name) m.set(h.item.name, (m.get(h.item.name) || 0) + 1); return m; }, [heat]);
  const cats = useMemo(() => ITEM_CATS.map((c) => ({ ...c, items: items.filter((i) => i.category === c.id) })).filter((c) => c.items.length), [items]);
  const [cat, setCat] = useState('grocery');
  const [all, setAll] = useState(false);
  const cur = cats.find((c) => c.id === cat) || cats[0];
  const sorted = useMemo(() => cur ? [...cur.items].sort((a, b) => (b.shops > 0) - (a.shops > 0) || (pop.get(b.name) || 0) - (pop.get(a.name) || 0)
    || (stapleRank.get(a.slug) ?? 99) - (stapleRank.get(b.slug) ?? 99) || b.shops - a.shops || (a.nearest_m ?? 1e9) - (b.nearest_m ?? 1e9)) : [], [cur, pop]);
  const shown = all ? sorted : sorted.slice(0, 9);

  return (
    <section className="mt-8">
      <h2 className="text-[20px] font-bold leading-tight">{t('h_shelf')}</h2>
      <div className="mt-0.5 flex items-center gap-1.5 text-[12.5px] text-fg-3"><span className="livedot h-1.5 w-1.5 rounded-full bg-ok" />{t('h_shelf_s')}</div>
      {!cur ? (
        <div className="mt-3 grid grid-cols-3 gap-2.5">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="aspect-[4/5] animate-pulse rounded-[22px] bg-d-2" />)}</div>
      ) : (
        <>
          <div className="no-scrollbar -mx-4 mt-3 flex gap-2 overflow-x-auto px-4 pb-1">
            {cats.map((c) => {
              const on = c.id === cur.id;
              return (
                <button key={c.id} onClick={() => { setCat(c.id); setAll(false); }}
                  className={`relative flex h-11 shrink-0 items-center gap-1.5 rounded-full pl-1.5 pr-4 text-[14px] font-semibold transition-colors ${on ? 'text-d-bg' : 'bg-d-1 text-fg ring-1 ring-black/[.06]'}`}>
                  {on && <motion.span layoutId="shelf-cat" className="absolute inset-0 rounded-full bg-pr" transition={{ type: 'spring', damping: 28, stiffness: 340 }} />}
                  <span className="relative grid h-8 w-8 place-items-center rounded-full bg-d-bg"><ItemIcon icon={c.art} size={28} /></span>
                  <span className="relative whitespace-nowrap">{pick(c.en, c.kn)}</span>
                </button>
              );
            })}
          </div>
          <motion.div key={cur.id + (all ? '+' : '')} className="mt-3 grid grid-cols-3 gap-2.5" initial="h" animate="s" variants={{ s: { transition: { staggerChildren: 0.03 } } }}>
            {shown.map((it) => (
              <motion.button key={it.id} variants={{ h: { opacity: 0, y: 10, scale: 0.97 }, s: { opacity: 1, y: 0, scale: 1 } }} whileTap={{ scale: 0.95 }}
                onClick={() => onItem(it)} className="flex flex-col rounded-[22px] bg-d-1 p-2 text-left ring-1 ring-black/[.05]">
                <span className="relative grid aspect-square w-full place-items-center rounded-[16px] bg-d-2">
                  <ItemIcon icon={it.icon} id={it.id} size={66} className={it.shops ? '' : 'opacity-55 grayscale'} />
                  {it.shops > 0 && <span className="num absolute left-1.5 top-1.5 rounded-full bg-d-1/90 px-1.5 py-0.5 text-[10.5px] font-semibold text-fg-2">{dist(it.nearest_m, t)}</span>}
                </span>
                <span className="mt-2 line-clamp-2 min-h-[2.4em] px-0.5 text-[13.5px] font-semibold leading-[1.2]">{pick(it.name, it.name_kn)}</span>
                {it.shops ? (
                  <span className="mt-1 flex items-center gap-1.5 whitespace-nowrap px-0.5 text-[12px] font-semibold text-ok">
                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-ok" />{t(it.shops === 1 ? 'h_1shop' : 'h_nshops', { n: it.shops })}
                  </span>
                ) : <span className="mt-1 whitespace-nowrap px-0.5 text-[12px] font-semibold text-hot">{t('h_nowhere')}</span>}
              </motion.button>
            ))}
          </motion.div>
          {sorted.length > 9 && (
            <button onClick={() => setAll((a) => !a)} className="mt-3 h-11 w-full rounded-full bg-d-2 text-[14px] font-semibold text-fg-2 active:bg-d-3">{all ? t('h_less') : t('h_all', { n: sorted.length })}</button>
          )}
        </>
      )}
    </section>
  );
}

/** Shops by ring, the way a villager travels: own village, next village, town. */
function ShopRings({ shops, onShop, onMap }) {
  const { t, pick } = useT();
  const [open, setOpen] = useState({});
  const rings = useMemo(() => {
    const g = [[], [], []];
    for (const s of shops) g[s.distance_m < 1500 ? 0 : s.distance_m < 6000 ? 1 : 2].push(s);
    return g;
  }, [shops]);
  const titles = [t('ring_own'), t('ring_next'), t('ring_town')];
  return (
    <section className="mt-8">
      <div className="flex items-end justify-between gap-3">
        <h2 className="text-[20px] font-bold leading-tight">{t('cu_shops')}</h2>
        <button onClick={onMap} className="flex h-9 shrink-0 items-center gap-1.5 rounded-full bg-d-2 px-3.5 text-[13px] font-semibold text-fg-2 active:bg-d-3"><Icon name="Map" size={15} />{t('cu_map')}</button>
      </div>
      {rings.map((g, gi) => g.length ? (
        <div key={gi} className="mt-4">
          <div className="flex items-center gap-3 text-[11.5px] font-semibold uppercase tracking-[.08em] text-fg-3">
            {titles[gi]}<span className="num font-normal normal-case tracking-normal">{g.length}</span><span className="h-px flex-1 bg-black/[.07]" />
          </div>
          <div className="mt-2 overflow-hidden rounded-[22px] bg-d-1 ring-1 ring-black/[.05]">
            {(open[gi] ? g : g.slice(0, 3)).map((s) => {
              const cat = CATEGORY[s.category] || CATEGORY.general;
              const on = isOpen(s.opens, s.closes);
              const lm = pick(s.landmark, s.landmark_kn);
              return (
                <div key={s.id} className="flex items-center gap-3 border-t border-black/[.05] px-3 py-3 first:border-0">
                  <button onClick={() => onShop(s)} className="flex min-w-0 flex-1 items-center gap-3 text-left active:opacity-70">
                    <span className="grid h-12 w-12 shrink-0 place-items-center rounded-2xl bg-d-2"><ItemIcon icon={cat.art} size={40} /></span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[15px] font-semibold leading-tight">{pick(s.name, s.name_kn)}</span>
                      <span className="mt-1 flex items-center gap-1.5 whitespace-nowrap text-[12.5px] text-fg-3">
                        <span className={`flex items-center gap-1 font-semibold ${on ? 'text-fg' : 'text-hot'}`}><span className={`h-1.5 w-1.5 rounded-full ${on ? 'bg-fg' : 'bg-hot'}`} />{on ? t('open_now') : t('closed')}</span>
                        <span className="num">· {dist(s.distance_m, t)}</span>
                      </span>
                      {lm && <span className="mt-0.5 flex items-center gap-1 text-[12px] text-fg-3"><Icon name="MapPin" size={11} className="shrink-0" /><span className="truncate">{lm}</span></span>}
                    </span>
                  </button>
                  {s.phone ? (
                    <a href={`tel:${s.phone}`} className="flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-d-1 pl-3 pr-3.5 text-[13.5px] font-bold ring-1 ring-black/[.14] active:bg-d-2">
                      <Icon name="Phone" size={15} />{t('call')}
                    </a>
                  ) : <Icon name="ChevronRight" size={18} className="shrink-0 text-fg-3" />}
                </div>
              );
            })}
          </div>
          {g.length > 3 && !open[gi] && (
            <button onClick={() => setOpen((o) => ({ ...o, [gi]: true }))} className="mt-2 flex h-11 w-full items-center justify-center gap-1.5 rounded-full bg-d-2 text-[14px] font-semibold active:bg-d-3">{t('cu_more', { n: g.length - 3 })}<Icon name="ChevronDown" size={16} /></button>
          )}
        </div>
      ) : null)}
    </section>
  );
}
