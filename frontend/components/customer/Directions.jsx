'use client';
// Live directions to the chosen shop. The map flies into the shop (it rises in 3D, so you know what to look for),
// then back out to you, and guides you turn by turn: the next turn big at the top, the map turning with you,
// a new way if you leave the road, and "you've arrived" with the shop's board photo at the door.
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Icon } from '@/components/ui/Icon';
import { useT } from '@/lib/i18n';
import { dist } from '@/lib/client';
import { speak } from '@/lib/feedback';
import { lengths, nextStep, project, stepText, turnIcon } from '@/lib/nav';

const metres = (a, b) => Math.hypot((a.lat - b.lat) * 110540, (a.lng - b.lng) * 111320 * Math.cos((a.lat * Math.PI) / 180));

/** Where am I, once (5 s at most). null when Location is off or refused. */
export function locateOnce(ms = 5000) {
  return new Promise((res) => {
    if (!navigator.geolocation) return res(null);
    const stop = setTimeout(() => res(null), ms);
    navigator.geolocation.getCurrentPosition(
      (p) => { clearTimeout(stop); res({ lat: p.coords.latitude, lng: p.coords.longitude, acc: p.coords.accuracy }); },
      () => { clearTimeout(stop); res(null); },
      { enableHighAccuracy: true, maximumAge: 30000, timeout: ms },
    );
  });
}

/** Follows me along the route while guiding. */
export function useLiveNav({ route, mapRef, onReroute, lang, t, pick }) {
  const [pos, setPos] = useState(null);
  const [on, setOn] = useState(false);
  const [follow, setFollow] = useState(true);
  const watch = useRef(null), offN = useRef(0), lastRe = useRef(0), said = useRef(-1);
  const coords = route?.geometry?.coordinates;
  const cum = useMemo(() => (coords ? lengths(coords) : null), [coords]);
  const prog = useMemo(() => (pos && cum ? project(pos, coords, cum) : null), [pos, cum, coords]);
  const total = cum ? cum[cum.length - 1] : 0;
  const along = prog?.along || 0;
  const steps = route?.steps || [];
  const idx = steps.length ? nextStep(steps, along) : 0;
  const step = steps[idx];
  const toTurn = step ? Math.max(0, step.along - along) : 0;
  const left = Math.max(0, total - along);
  const shop = route?.shop;
  const arrived = !!(on && pos && shop && (left < 25 || metres(pos, shop) < 30));
  const heading = pos?.heading ?? prog?.heading ?? null;

  const stopWatch = () => { if (watch.current != null) navigator.geolocation?.clearWatch(watch.current); watch.current = null; };
  const start = useCallback((first) => {
    if (first) setPos(first);
    setOn(true); setFollow(true); offN.current = 0; said.current = -1;
    if (watch.current == null && navigator.geolocation) {
      watch.current = navigator.geolocation.watchPosition((p) => {
        const c = p.coords;
        setPos({ lat: c.latitude, lng: c.longitude, acc: c.accuracy, heading: c.speed > 0.7 && c.heading != null && !isNaN(c.heading) ? c.heading : null });
      }, () => {}, { enableHighAccuracy: true, maximumAge: 2000, timeout: 20000 });
    }
  }, []);
  const stop = useCallback(() => { stopWatch(); setOn(false); setPos(null); }, []);
  useEffect(() => () => stopWatch(), []);

  // the camera stays on me while guiding, unless a finger moved the map (then a "back to me" button shows)
  useEffect(() => {
    if (!on || !follow || !pos || arrived) return;
    mapRef.current?.follow({ lat: pos.lat, lng: pos.lng, heading });
  }, [on, follow, pos?.lat, pos?.lng, heading, arrived]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    const m = mapRef.current?.map?.();
    if (!m || !on) return;
    const off = () => setFollow(false);
    m.on('dragstart', off);
    return () => m.off('dragstart', off);
  }, [on, mapRef]);

  // at the door: the shop rises in 3D again, so you recognise it
  useEffect(() => {
    if (arrived && shop) mapRef.current?.showShop({ id: shop.shop_id, lat: shop.lat, lng: shop.lng }, { direct: true });
  }, [arrived]); // eslint-disable-line react-hooks/exhaustive-deps

  // left the road: a new way from here (at most every 15 s)
  useEffect(() => {
    if (!on || !prog || arrived) return;
    offN.current = prog.off > 45 ? offN.current + 1 : 0;
    if (offN.current >= 2 && Date.now() - lastRe.current > 15000) { lastRe.current = Date.now(); offN.current = 0; onReroute?.(pos); }
  }, [prog]); // eslint-disable-line react-hooks/exhaustive-deps

  // say each turn once, when it comes up
  useEffect(() => {
    if (!on || !step) return;
    if (arrived) { if (said.current !== 'arrived') { said.current = 'arrived'; speak(t('nv_arrived_s', { shop: pick(shop.name, shop.name_kn) }), lang); } return; }
    if (said.current !== idx && toTurn < 120) { said.current = idx; speak(stepText(step, t, pick), lang); }
  }, [on, idx, toTurn < 120, arrived]); // eslint-disable-line react-hooks/exhaustive-deps

  return { pos, on, follow, setFollow, start, stop, step, idx, toTurn, left, arrived, heading, total };
}

/** The next turn, big, at the top of the screen. */
export function TurnBanner({ nav }) {
  const { t, pick } = useT();
  const show = nav.on && nav.step && !nav.arrived;
  return (
    <AnimatePresence>
      {show && (
        <motion.div key="turn" initial={{ y: -80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: -80, opacity: 0 }}
          className="pointer-events-none absolute inset-x-0 top-0 z-30 p-3 pt-[max(12px,env(safe-area-inset-top))]">
          <div className="mx-auto flex max-w-[560px] items-center gap-3.5 rounded-[24px] bg-pr p-4 text-white shadow-[0_12px_32px_rgba(11,31,58,.35)]">
            <motion.span key={nav.idx} initial={{ scale: 0.6, rotate: -20 }} animate={{ scale: 1, rotate: 0 }} className="grid h-14 w-14 shrink-0 place-items-center rounded-2xl bg-white/15">
              <Icon name={turnIcon(nav.step)} size={32} strokeWidth={2.4} />
            </motion.span>
            <div className="min-w-0 flex-1">
              <div className="num text-[24px] font-bold leading-none">{nav.toTurn < 15 ? t('nv_now') : t('nv_in', { d: dist(Math.round(nav.toTurn / 10) * 10, t) })}</div>
              <div className="mt-1 line-clamp-2 text-[15px] font-semibold leading-snug text-white/90">{stepText(nav.step, t, pick)}</div>
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** The card under the map: time, the way in steps, and the buttons a person needs. */
export function DirectionsCard({ route, place, nav, onStart, onEnd, onBack }) {
  const { t, pick } = useT();
  const [all, setAll] = useState(false);
  const r = route.shop;
  const gmaps = `https://www.google.com/maps/dir/?api=1&destination=${r.lat},${r.lng}&travelmode=${route.mode === 'foot' ? 'walking' : 'driving'}`;
  const [photoOk, setPhotoOk] = useState(true);

  if (route.loading) return (
    <div className="rounded-[26px] bg-d-1 p-5 ring-1 ring-black/[.05] shadow-e1">
      <div className="text-[18px] font-bold">{pick(r.name, r.name_kn)}</div>
      <div className="mt-1 flex items-center gap-2 text-[14px] text-fg-3"><Icon name="Loader2" size={16} className="animate-spin" />{t('nv_gps_wait')}</div>
    </div>
  );

  if (nav.arrived) return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="overflow-hidden rounded-[26px] bg-d-1 ring-1 ring-black/[.05] shadow-e1">
      {photoOk && <img src={`/api/shopphoto/${r.shop_id}`} alt="" onError={() => setPhotoOk(false)} className="h-36 w-full object-cover" />}
      <div className="p-5">
        <div className="flex items-center gap-3">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-pr text-white"><Icon name="Check" size={24} strokeWidth={2.8} /></span>
          <div className="min-w-0">
            <div className="text-[22px] font-bold leading-tight">{t('nv_arrived')}</div>
            <div className="truncate text-[14.5px] text-fg-2">{t('nv_arrived_s', { shop: pick(r.name, r.name_kn) })}</div>
          </div>
        </div>
        {(r.landmark || r.village) && <div className="mt-3 rounded-2xl bg-sky-pale px-3.5 py-2.5 text-[14px] font-medium">{pick(r.landmark, r.landmark_kn) || r.village}</div>}
        <div className="mt-4 grid grid-cols-2 gap-2">
          {r.phone ? <a href={`tel:${r.phone}`} className="dbtn-dark h-12 text-[15px]"><Icon name="Phone" size={17} />{t('call')}</a> : <span />}
          <button onClick={onEnd} className="dbtn-white h-12 text-[15px]">{t('nv_end')}</button>
        </div>
      </div>
    </motion.div>
  );

  const steps = (route.steps || []).filter((s) => s.type !== 'depart');
  const ahead = nav.on ? steps.filter((s) => s.along > (nav.total - nav.left) + 4) : steps;
  const shown = all ? ahead : ahead.slice(0, 3);
  const mins = Math.max(1, Math.round(((nav.on ? nav.left : route.distance) / route.distance) * route.duration / 60));
  return (
    <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="rounded-[26px] bg-d-1 p-4 text-fg ring-1 ring-black/[.05] shadow-e1">
      <div className="flex items-center gap-3">
        <div className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-sky"><Icon name={route.mode === 'foot' ? 'Footprints' : 'Bike'} size={21} /></div>
        <div className="min-w-0 flex-1">
          <div className="num text-[28px] font-bold leading-none">{t('cu_min', { m: mins })}</div>
          <div className="mt-1 truncate text-[13px] text-fg-3">
            {nav.on ? t('nv_left_total', { d: dist(nav.left, t) }) : dist(route.distance, t)} · {pick(r.name, r.name_kn)}
          </div>
        </div>
        <button onClick={onBack} aria-label={t('close_route')} className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-d-2"><Icon name="X" size={19} /></button>
      </div>

      <div className={`mt-2.5 flex items-center gap-1.5 text-[12.5px] ${route.from === 'gps' ? 'text-fg-3' : 'font-semibold text-fg-2'}`}>
        <Icon name={route.from === 'gps' ? 'LocateFixed' : 'MapPinOff'} size={14} />
        {route.from === 'gps' ? t('rt_from_here') : t('rt_from_saved', { place: pick(place.name, place.name_kn) })}
        {!route.road && <span className="ml-1 font-semibold text-fg-2">· {t('rt_not_road')}</span>}
      </div>

      <div className="mt-3 flex gap-2">
        {!nav.on && route.from === 'gps' && <button onClick={onStart} className="dbtn-white h-12 flex-1 text-[15.5px]"><Icon name="Navigation2" size={18} />{t('rt_start')}</button>}
        {nav.on && !nav.follow && <button onClick={() => nav.setFollow(true)} className="dbtn-white h-12 flex-1 text-[15px]"><Icon name="LocateFixed" size={18} />{t('you_are_at')}</button>}
        <a href={gmaps} target="_blank" rel="noreferrer" className={`dbtn-dark h-12 text-[14.5px] ${(!nav.on && route.from === 'gps') || (nav.on && !nav.follow) ? 'px-4' : 'flex-1'}`}>
          <Icon name="Map" size={17} />Google Maps
        </a>
        {r.phone && <a href={`tel:${r.phone}`} aria-label={t('call')} className="dbtn-dark h-12 w-12 shrink-0"><Icon name="Phone" size={18} /></a>}
        {nav.on && <button onClick={onEnd} className="dbtn h-12 shrink-0 bg-fg px-4 text-[14.5px] text-white">{t('nv_end')}</button>}
      </div>
      {route.from !== 'gps' && <div className="mt-2 text-[12.5px] text-fg-3">{t('nv_no_gps')}</div>}

      {shown.length > 0 && (
        <ol className="mt-3.5 rounded-[20px] bg-d-bg px-3.5 py-2.5">
          {shown.map((s, i) => (
            <li key={`${s.along}-${i}`} className="flex items-center gap-3 py-1.5">
              <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-xl ${i === 0 && nav.on ? 'bg-pr text-white' : 'bg-d-1 ring-1 ring-black/[.06]'}`}><Icon name={turnIcon(s)} size={17} /></span>
              <span className="min-w-0 flex-1 text-[14px] font-medium leading-snug">{stepText(s, t, pick)}</span>
              <span className="num shrink-0 text-[12px] text-fg-3">{dist(Math.max(0, s.along - (nav.on ? nav.total - nav.left : 0)), t)}</span>
            </li>
          ))}
          {ahead.length > 3 && (
            <button onClick={() => setAll(!all)} className="mt-1 flex h-9 w-full items-center justify-center gap-1 text-[13px] font-semibold text-fg-2">
              {all ? <Icon name="ChevronUp" size={15} /> : <>{t('nv_steps')} ({ahead.length})<Icon name="ChevronDown" size={15} /></>}
            </button>
          )}
        </ol>
      )}
    </motion.div>
  );
}
