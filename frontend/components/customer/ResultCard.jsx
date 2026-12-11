'use client';
import { motion } from 'framer-motion';
import { Icon } from '@/components/ui/Icon';
import { useT } from '@/lib/i18n';
import { ago, dist, isOpen, rupee, travel, travelParts } from '@/lib/client';
import { LANDMARK_ICON } from '@/components/map/landmarkIcons';
import { UNIT_KN } from '@/lib/units';

/** How sure we are the item is on the shelf, in words a villager trusts. Never an exact count. */
export function sureness(r) {
  const c = Number(r.confidence ?? 0.7);
  const h = (Date.now() - new Date(r.updated_at).getTime()) / 36e5;
  if (c >= 0.85 && h < 72) return 'sure';
  if (c >= 0.6) return 'likely';
  return 'check';
}

export function viaText(r, t) {
  const when = ago(r.updated_at, t);
  return r.source === 'sale' ? t('cu_via_sale', { t: when }) : r.source === 'stock_in' ? t('cu_via_in', { t: when }) : t('cu_via_shop', { t: when });
}

/** Price per kg / l for loose items, the way people say it. */
export function priceLabel(price, unit, lang) {
  if (price == null) return null;
  const n = Number(price);
  if (unit === 'g') return { v: rupee(Math.round(n * 1000)), u: lang === 'kn' ? 'ಕೆಜಿ' : 'kg' };
  if (unit === 'ml') return { v: rupee(Math.round(n * 1000)), u: lang === 'kn' ? 'ಲೀ' : 'l' };
  return { v: rupee(n), u: lang === 'kn' ? UNIT_KN[unit] || unit : unit };
}

export function ResultCard({ r, rank, item, selected, onSelect, onGo, onKeep, onShop, delay = 0 }) {
  const { t, pick, lang } = useT();
  const open = isOpen(r.opens, r.closes);
  const sure = sureness(r);
  const few = Number(r.qty) < (['kg', 'l', 'bag'].includes(item.unit) ? 3 : ['g', 'ml', 'ft', 'm'].includes(item.unit) ? 300 : 4);
  const price = priceLabel(r.price, r.price_unit || item.unit, lang);
  const first = rank === 0;

  return (
    <motion.div layout initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay, type: 'spring', damping: 24, stiffness: 260 }}
      onClick={onSelect}
      className={`rounded-[22px] p-4 ring-1 transition ${first ? 'bg-d-2 ring-black/[.06]' : 'bg-d-1 ring-black/[.06]'} ${selected ? '!ring-pr' : ''}`}>
      <div className="flex items-start gap-3">
        <div className={`grid h-9 w-9 shrink-0 place-items-center rounded-full text-[15px] font-semibold ${first ? 'bg-pr text-white' : 'bg-d-3 text-fg'}`}>{rank + 1}</div>
        <button onClick={(e) => { e.stopPropagation(); onShop?.(); }} className="min-w-0 flex-1 text-left">
          <div className="truncate text-[17px] font-semibold leading-snug">{pick(r.name, r.name_kn)}</div>
          <div className="mt-0.5 line-clamp-1 text-[13.5px] text-fg-2">{pick(r.landmark, r.landmark_kn) || r.village}</div>
        </button>
        <div className="shrink-0 text-right">
          {price ? (<><div className="num text-[19px] font-semibold leading-none">{price.v}</div><div className="mt-1 text-[11px] text-fg-3">/ {price.u}</div></>)
            : <div className="mt-0.5 text-[11.5px] text-fg-3">{t('cu_price_shop')}</div>}
        </div>
      </div>

      <div className="mt-3 flex items-center gap-2 pl-12">
        <span className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-2.5 py-1 text-[12.5px] font-medium ${sure === 'check' ? 'bg-hot-soft text-hot' : sure === 'sure' ? 'bg-pr text-white' : 'bg-d-3 text-fg'}`}>
          {sure === 'sure' && <span className="livedot h-1.5 w-1.5 rounded-full bg-d-bg" />}
          {t(sure === 'sure' ? 'cu_sure' : sure === 'likely' ? 'cu_likely' : 'cu_check')}
        </span>
        <span className="min-w-0 truncate text-[12.5px] text-fg-3">{viaText(r, t)}{few ? ` · ${t('few')}` : ''}</span>
      </div>

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 pl-12 text-[13px] text-fg-2">
        <span className="num font-medium text-fg">{dist(r.distance_m, t)}</span>
        <span>{travel(r.distance_m, t)}</span>
        <span className={open ? '' : 'text-hot'}>{open ? t('open_now') : t('closed')}</span>
      </div>

      <div className="mt-3.5 grid grid-cols-[1.5fr_1fr_1fr] gap-2">
        <button onClick={(e) => { e.stopPropagation(); onGo(); }} className={`${first ? 'dbtn-white' : 'dbtn-dark'} h-11 text-[14px]`}><Icon name="Navigation" size={16} />{t('go')}</button>
        <a onClick={(e) => e.stopPropagation()} href={r.phone ? `tel:${r.phone}` : undefined}
          className={`dbtn-dark h-11 text-[14px] ${r.phone ? '' : 'pointer-events-none opacity-40'}`}><Icon name="Phone" size={16} />{t('call')}</a>
        <button onClick={(e) => { e.stopPropagation(); onKeep(); }} className="dbtn-dark h-11 text-[14px]"><Icon name="Hand" size={16} />{t('keep')}</button>
      </div>
    </motion.div>
  );
}

/**
 * The answer, big: the nearest shop that has it. "Has it" and how sure, the shop and its landmark,
 * travel time / distance / price, and one big "Take me there". Nearer shops that don't have it are named above it.
 */
export function AnswerCard({ r, item, skipped = [], onGo, onKeep, onShop }) {
  const { t, pick, lang } = useT();
  const open = isOpen(r.opens, r.closes);
  const sure = sureness(r);
  const price = priceLabel(r.price, r.price_unit || item.unit, lang);
  const tr = travelParts(r.distance_m);
  return (
    <motion.div initial={{ opacity: 0, y: 18, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: 'spring', damping: 22, stiffness: 230, delay: 0.1 }}
      className="overflow-hidden rounded-[28px] bg-d-1 ring-1 ring-black/[.06] shadow-e2">
      {skipped.length > 0 && (
        <div className="flex items-center gap-2.5 border-b border-black/[.05] bg-d-bg px-4 py-2.5">
          <div className="flex shrink-0 -space-x-1.5">
            {skipped.slice(0, 3).map((s, i) => (
              <motion.span key={s.id} initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ delay: 0.35 + i * 0.08, type: 'spring', damping: 14 }}
                className="grid h-6 w-6 place-items-center rounded-full bg-d-3 text-fg-3 ring-2 ring-d-bg"><Icon name="X" size={11} strokeWidth={3.2} /></motion.span>
            ))}
          </div>
          <div className="min-w-0 text-[12.5px] leading-snug text-fg-2">{t('cu_skip', { n: skipped.length })}</div>
        </div>
      )}
      <div className="p-4">
        <div className="flex items-center gap-2">
          <motion.span initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', damping: 12, stiffness: 300, delay: 0.25 }}
            className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-[13.5px] font-bold ${sure === 'check' ? 'bg-d-2 text-fg' : 'bg-ok text-white'}`}>
            <Icon name={sure === 'check' ? 'PhoneCall' : 'Check'} size={14} strokeWidth={3} />{t(sure === 'sure' ? 'cu_sure' : sure === 'likely' ? 'cu_likely' : 'cu_check')}
          </motion.span>
          <span className="min-w-0 truncate text-[12px] text-fg-3">{viaText(r, t)}</span>
        </div>
        <button onClick={onShop} className="mt-3 block w-full text-left">
          <div className="text-[23px] font-bold leading-[1.15]">{pick(r.name, r.name_kn)}</div>
          <div className="mt-1.5 flex items-center gap-1.5 text-[14px] text-fg-2">
            <Icon name="MapPin" size={15} className="shrink-0 text-fg-3" />
            <span className="min-w-0 truncate">{pick(r.landmark, r.landmark_kn) || r.village}</span>
            <span className={`shrink-0 text-[12.5px] font-semibold ${open ? 'text-ok' : 'text-hot'}`}>· {open ? t('open_now') : t('closed')}</span>
          </div>
        </button>
        <div className="mt-4 grid grid-cols-3 rounded-[18px] bg-d-bg py-3 text-center">
          <div className="px-1">
            <div className="num text-[22px] font-bold leading-none">{tr.min}<span className="ml-0.5 text-[12px] font-semibold text-fg-3">{t('min_s')}</span></div>
            <div className="mt-1 flex items-center justify-center gap-1 text-[11.5px] text-fg-3"><Icon name={tr.mode === 'walk' ? 'Footprints' : 'Bus'} size={12} />{t(tr.mode === 'walk' ? 'by_walk' : 'by_bus')}</div>
          </div>
          <div className="border-x border-black/[.06] px-1">
            <div className="num text-[22px] font-bold leading-none">{dist(r.distance_m, t)}</div>
            <div className="mt-1 text-[11.5px] text-fg-3">{t('away')}</div>
          </div>
          <div className="px-1">
            {price ? (<><div className="num text-[22px] font-bold leading-none">{price.v}</div><div className="mt-1 text-[11.5px] text-fg-3">/ {price.u}</div></>)
              : (<><div className="text-[14px] font-semibold leading-[22px] text-fg-2">–</div><div className="mt-1 text-[11.5px] text-fg-3">{t('cu_price_shop')}</div></>)}
          </div>
        </div>
        <motion.button whileTap={{ scale: 0.97 }} onClick={onGo} className="dbtn-white mt-3 h-14 w-full text-[16.5px]"><Icon name="Navigation" size={19} />{t('take_me')}</motion.button>
        <div className={`mt-2 grid gap-2 ${r.phone ? 'grid-cols-2' : 'grid-cols-1'}`}>
          {r.phone && <a href={`tel:${r.phone}`} className="dbtn-dark h-12 text-[14.5px]"><Icon name="Phone" size={17} />{t('call')}</a>}
          <button onClick={onKeep} className="dbtn-dark h-12 text-[14.5px]"><Icon name="Hand" size={17} />{t('keep')}</button>
        </div>
      </div>
    </motion.div>
  );
}

/** Other shops that have it: one compact line each. */
export function ResultRow({ r, rank, item, selected, onSelect, onGo, onShop, delay = 0 }) {
  const { t, pick, lang } = useT();
  const sure = sureness(r);
  const price = priceLabel(r.price, r.price_unit || item.unit, lang);
  return (
    <motion.div layout initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay, type: 'spring', damping: 24, stiffness: 260 }}
      onClick={onSelect} className={`flex items-center gap-3 rounded-[20px] bg-d-1 p-3 ring-1 transition ${selected ? 'ring-fg' : 'ring-black/[.06]'}`}>
      <span className="grid h-8 w-8 shrink-0 place-items-center rounded-full bg-ok-soft text-[13.5px] font-bold text-ok">{rank + 1}</span>
      <button onClick={(e) => { e.stopPropagation(); onShop?.(); }} className="min-w-0 flex-1 text-left">
        <div className="truncate text-[15px] font-semibold">{pick(r.name, r.name_kn)}</div>
        <div className="mt-0.5 flex items-center gap-1.5 truncate text-[12.5px] text-fg-3">
          <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${sure === 'check' ? 'bg-fg-3' : 'bg-ok'}`} />
          <span className="truncate">{t(sure === 'sure' ? 'cu_sure' : sure === 'likely' ? 'cu_likely' : 'cu_check')} · {dist(r.distance_m, t)}{price ? ` · ${price.v}/${price.u}` : ''}</span>
        </div>
      </button>
      <button onClick={(e) => { e.stopPropagation(); onGo(); }} className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-pr pl-3 pr-3.5 text-[13.5px] font-bold text-white active:scale-95"><Icon name="Navigation" size={14} />{t('go')}</button>
    </motion.div>
  );
}

function Glyph({ kind }) {
  const d = LANDMARK_ICON[kind] || LANDMARK_ICON.place;
  return <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" dangerouslySetInnerHTML={{ __html: d }} />;
}

/** The way there in landmarks, the way villagers give directions: "pass the temple, through Kyatasandra, next to the bus stand". */
export function RouteCard({ route, place, onClose, view = 'shop', onView }) {
  const { t, pick } = useT();
  const r = route.shop;
  const steps = route.landmarks;
  const gmaps = `https://www.google.com/maps/dir/?api=1&destination=${r.lat},${r.lng}&travelmode=${route.mode === 'foot' ? 'walking' : 'driving'}`;
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="rounded-[26px] bg-d-1 ring-1 ring-black/[.05] shadow-e1 p-4 text-fg">
      <div className="flex items-center gap-3">
        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-pr text-white"><Icon name={route.mode === 'foot' ? 'Footprints' : 'Bus'} size={21} /></div>
        <div className="min-w-0 flex-1">
          <div className="num text-[30px] font-semibold leading-none">{t('cu_min', { m: Math.max(1, Math.round(route.duration / 60)) })}</div>
          <div className="mt-1 truncate text-[13px] text-fg-3">{dist(route.distance, t)}{route.road ? ` · ${t('by_road')}` : ''}</div>
        </div>
        <a href={gmaps} target="_blank" rel="noreferrer" aria-label={t('open_gmaps')} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-d-2"><Icon name="ExternalLink" size={17} /></a>
        <button onClick={onClose} aria-label={t('close_route')} className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-d-2"><Icon name="X" size={18} /></button>
      </div>

      {onView && (
        <div className="mt-3 grid grid-cols-2 gap-1 rounded-full bg-d-2 p-1">
          {[['shop', 'Store', 'rt_view_shop'], ['way', 'Route', 'rt_view_way']].map(([v, ic, k]) => (
            <button key={v} onClick={() => onView(v)} aria-pressed={view === v}
              className={`flex h-10 items-center justify-center gap-1.5 rounded-full text-[13.5px] font-semibold transition ${view === v ? 'bg-pr text-white' : 'text-fg-3'}`}>
              <Icon name={ic} size={16} />{t(k)}
            </button>
          ))}
        </div>
      )}

      <div className="mt-3.5 rounded-[20px] bg-d-bg px-3.5 py-3">
        <ol>
          <Step dot={<span className="h-3 w-3 rounded-full border-2 border-fg" />} text={t('rt_from', { place: pick(place.name, place.name_kn) })} />
          {steps === undefined ? (
            <Step dot={<span className="h-3 w-3 animate-spin rounded-full border-2 border-fg/20 border-t-fg" />} text={t('rt_looking')} dim />
          ) : steps.length ? steps.map((s, i) => (
            <Step key={i} i={i} dot={<span className="grid h-6 w-6 place-items-center rounded-full bg-pr text-white"><Glyph kind={s.kind} /></span>}
              text={t(s.kind === 'place' ? 'rt_via' : 'rt_pass', { name: pick(s.name, s.name_kn) })} sub={dist(s.along, t)} />
          )) : <Step dot={<span className="h-1.5 w-1.5 rounded-full bg-fg/30" />} text={t('rt_straight')} dim />}
          <Step last dot={<span className="grid h-6 w-6 place-items-center rounded-full bg-pr text-white"><Icon name="Check" size={13} strokeWidth={3.2} /></span>}
            text={pick(r.name, r.name_kn)} sub2={pick(r.landmark, r.landmark_kn) || r.village} strong />
        </ol>
      </div>
    </motion.div>
  );
}

function Step({ dot, text, sub, sub2, last, strong, dim, i = 0 }) {
  return (
    <motion.li initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.1 + i * 0.12 }} className="relative flex gap-3 pb-2.5 last:pb-0">
      {!last && <span className="absolute left-3 top-6 bottom-0 w-px -translate-x-1/2 bg-fg/15" />}
      <span className="relative grid h-6 w-6 shrink-0 place-items-center">{dot}</span>
      <span className="min-w-0 flex-1 pt-0.5">
        <span className={`block truncate text-[14.5px] leading-snug ${strong ? 'font-bold' : 'font-medium'} ${dim ? 'text-fg-3' : ''}`}>{text}</span>
        {sub2 && <span className="mt-0.5 block truncate text-[12.5px] text-fg-3">{sub2}</span>}
      </span>
      {sub && <span className="num shrink-0 pt-0.5 text-[12px] text-fg-3">{sub}</span>}
    </motion.li>
  );
}
