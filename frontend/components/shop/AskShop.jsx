'use client';
// A phone that runs no shop yet. Three screens:
//   ShopStart  : open my shop (it is already on Setu Santhe)  |  ask to add my shop
//   AskShop    : 1 where (GPS + a pin on the map)  2 the signboard photo (AI reads the name)  3 phone number
//   AskWaiting : "We'll call you". Checks by itself; once the team approves, the shop opens on this phone.
// Nobody can make a shop alone: the Setu Santhe team calls the number and looks at the pin and the board first.
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import maplibregl from 'maplibre-gl';
import { Icon } from '@/components/ui/Icon';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n';
import { api, deviceId, vibrate } from '@/lib/client';
import { pickImage } from '@/lib/media';
import { STYLE_URL, applyTheme } from '@/components/map/theme';

const REQ = 'ss_req';
export const pendingRequest = () => { try { return JSON.parse(localStorage.getItem(REQ) || 'null'); } catch { return null; } };
const savePending = (r) => { if (r) localStorage.setItem(REQ, JSON.stringify(r)); else localStorage.removeItem(REQ); };
const CATS = ['kirana', 'medical', 'hardware', 'electrical', 'agri', 'utensils', 'bakery', 'stationery', 'general'];
const CAT_ICON = { kirana: 'ShoppingBasket', medical: 'Pill', hardware: 'Wrench', electrical: 'Zap', agri: 'Sprout', utensils: 'CookingPot', bakery: 'Croissant', stationery: 'PencilRuler', general: 'Store' };
const TUMKUR = { lat: 13.3297, lng: 77.1103 };

// a smaller copy of the board photo to keep (the full one is only for reading the name)
async function shrink(dataUrl, max = 900, q = 0.72) {
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = dataUrl; });
  const s = Math.min(1, max / Math.max(img.width, img.height));
  const c = document.createElement('canvas');
  c.width = Math.round(img.width * s); c.height = Math.round(img.height * s);
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', q);
}

// ------------------------------------------------------------------ start

export function ShopStart({ shops = [], onAsk, onPick }) {
  const { t, pick, lang, setLang } = useT();
  const [list, setList] = useState(false);
  return (
    <main className="mx-auto flex min-h-[100dvh] max-w-md flex-col bg-d-bg px-6 pb-[max(24px,env(safe-area-inset-bottom))] pt-[max(48px,env(safe-area-inset-top))] text-fg">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-2.5">
          <img src="/brand/icon-192.png" alt="" className="h-10 w-10 rounded-[12px]" />
          <span className="text-[17px] font-bold">{t('app')}</span>
        </span>
        <button onClick={() => setLang(lang === 'kn' ? 'en' : 'kn')} className="grid h-11 min-w-11 place-items-center rounded-full bg-d-1 px-3 text-[13px] font-bold shadow-e1">{lang === 'kn' ? 'EN' : 'ಕ'}</button>
      </div>

      <div className="mt-10 overflow-hidden rounded-[28px] bg-sky p-6">
        <Icon name="Store" size={34} />
        <h1 className="mt-4 text-[26px] font-bold leading-tight">{t('st_hi')}</h1>
        <p className="mt-2 text-[15px] leading-snug text-fg-2">{t('st_sub')}</p>
      </div>

      <button onClick={onAsk} className="mt-6 flex w-full items-center gap-4 rounded-[24px] bg-pr p-5 text-left text-white active:scale-[.98]">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-white/15"><Icon name="MapPinned" size={24} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-[18px] font-bold leading-tight">{t('st_ask')}</span>
          <span className="mt-1 block text-[13.5px] text-white/75">{t('st_ask_s')}</span>
        </span>
        <Icon name="ChevronRight" size={22} />
      </button>

      <button onClick={() => setList(true)} className="mt-3 flex w-full items-center gap-4 rounded-[24px] bg-d-1 p-5 text-left ring-1 ring-black/[.07] active:bg-d-2">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-sky-pale"><Icon name="KeyRound" size={22} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-[16.5px] font-bold leading-tight">{t('st_have')}</span>
          <span className="mt-1 block text-[13.5px] text-fg-3">{t('st_have_s')}</span>
        </span>
        <Icon name="ChevronRight" size={20} className="text-fg-3" />
      </button>

      <Link href="/" className="mt-auto flex items-center justify-center gap-2 pt-8 text-[14px] font-medium text-fg-2">
        <Icon name="Search" size={16} />{t('st_customer')}
      </Link>

      {list && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/30" onClick={() => setList(false)}>
          <div className="mx-auto max-h-[72vh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-d-1 p-5 pb-[max(20px,env(safe-area-inset-bottom))]" onClick={(e) => e.stopPropagation()}>
            <div className="kick">{t('st_pick')}</div>
            <div className="mt-2 flex flex-col gap-1">
              {shops.map((s) => (
                <button key={s.id} onClick={() => { setList(false); onPick(s.slug); }} className="flex items-center gap-3 rounded-2xl px-3 py-3 text-left active:bg-d-2">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-[12px] bg-sky-pale text-[15px] font-bold">{(pick(s.name, s.name_kn) || 'S').trim()[0]}</span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15.5px] font-semibold">{pick(s.name, s.name_kn)}</span>
                    <span className="block truncate text-[12.5px] text-fg-3">{pick(s.landmark, s.landmark_kn) || s.village}</span>
                  </span>
                  <Icon name="ChevronRight" size={17} className="text-fg-3" />
                </button>
              ))}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}

// ------------------------------------------------------------------ the pin

function PinMap({ at, onMove, far }) {
  const box = useRef(null), map = useRef(null);
  const [moving, setMoving] = useState(false);
  useEffect(() => {
    let m, dead = false;
    (async () => {
      let style;
      try { style = await (await fetch(STYLE_URL)).json(); } catch { style = STYLE_URL; }
      if (dead) return;
      m = new maplibregl.Map({ container: box.current, style, center: [at.lng, at.lat], zoom: far ? 14.5 : 17.2, attributionControl: { compact: true }, pitch: 0, dragRotate: false });
      map.current = m;
      m.on('load', () => { try { applyTheme(m); } catch {} });
      m.on('movestart', () => setMoving(true));
      m.on('moveend', () => { setMoving(false); const c = m.getCenter(); onMove({ lat: c.lat, lng: c.lng }); });
    })();
    return () => { dead = true; m?.remove(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  // GPS found a better fix: fly there
  useEffect(() => {
    const m = map.current; if (!m) return;
    const c = m.getCenter();
    if (Math.abs(c.lat - at.lat) + Math.abs(c.lng - at.lng) > 1e-5) m.flyTo({ center: [at.lng, at.lat], zoom: 17.6, duration: 900 });
  }, [at.lat, at.lng]);
  return (
    <div className="relative h-[44vh] max-h-[360px] min-h-[240px] overflow-hidden rounded-[24px] bg-d-2 ring-1 ring-black/[.07]">
      <div ref={box} className="absolute inset-0" />
      {/* the pin stays in the middle; the map moves under it (like booking a ride) */}
      <div className="pointer-events-none absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-full">
        <motion.div animate={{ y: moving ? -10 : 0 }} transition={{ type: 'spring', stiffness: 400, damping: 22 }} className="flex flex-col items-center">
          <span className="grid h-12 w-12 place-items-center rounded-full bg-pr text-white shadow-e2 ring-4 ring-white"><Icon name="Store" size={22} /></span>
          <span className="h-3 w-1 rounded-b bg-pr" />
        </motion.div>
      </div>
      <span className={`pointer-events-none absolute left-1/2 top-1/2 h-2 w-5 -translate-x-1/2 rounded-full bg-black/25 blur-[2px] transition ${moving ? 'scale-75 opacity-50' : ''}`} />
    </div>
  );
}

// ------------------------------------------------------------------ ask

export function AskShop({ onBack, onSent }) {
  const { t } = useT();
  const toast = useToast();
  const [step, setStep] = useState(1);
  const [at, setAt] = useState(null);       // where the GPS put us
  const [pin, setPin] = useState(null);     // where the pin is now
  const [acc, setAcc] = useState(null);
  const [gps, setGps] = useState('idle');   // idle | finding | ok | off
  const [photo, setPhoto] = useState(null);
  const [reading, setReading] = useState(false);
  const [name, setName] = useState(''), [nameKn, setNameKn] = useState('');
  const [typing, setTyping] = useState(false);
  const [cat, setCat] = useState('kirana');
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const watch = useRef(null);

  useEffect(() => () => { if (watch.current != null) navigator.geolocation?.clearWatch(watch.current); }, []);

  function locate() {
    setGps('finding'); vibrate(10);
    if (!navigator.geolocation) { setGps('off'); setAt(TUMKUR); setPin(TUMKUR); return; }
    let best = null;
    const stop = setTimeout(() => { if (!best) { setGps('off'); setAt(TUMKUR); setPin(TUMKUR); } }, 15000);
    watch.current = navigator.geolocation.watchPosition((p) => {
      const c = { lat: p.coords.latitude, lng: p.coords.longitude };
      // keep the most accurate fix of the first few seconds
      if (!best || p.coords.accuracy < best.acc) {
        best = { ...c, acc: p.coords.accuracy };
        clearTimeout(stop); setGps('ok'); setAt(c); setPin(c); setAcc(Math.round(p.coords.accuracy));
      }
      if (p.coords.accuracy < 15) { navigator.geolocation.clearWatch(watch.current); watch.current = null; }
    }, () => { clearTimeout(stop); if (!best) { setGps('off'); setAt(TUMKUR); setPin(TUMKUR); } }, { enableHighAccuracy: true, maximumAge: 0, timeout: 15000 });
    setTimeout(() => { if (watch.current != null) { navigator.geolocation.clearWatch(watch.current); watch.current = null; } }, 20000);
  }

  async function board() {
    let img;
    try { img = await pickImage({ capture: true }); } catch { return; }
    setPhoto(await shrink(img)); setReading(true); setTyping(false);
    try {
      const out = await api('join/board', { method: 'POST', body: { image: await shrink(img, 1400, 0.8), device: deviceId() } });
      if (out.name_en) setName(out.name_en);
      if (out.name_kn) setNameKn(out.name_kn);
      if (out.phone && !phone) setPhone(out.phone);
      if (!out.name_en && !out.name_kn) { setTyping(true); toast({ title: t('sd_board_none'), body: t('sd_again') }); }
      else vibrate(15);
    } catch (e) { setTyping(true); toast({ title: t('error'), body: e.message, tone: 'bad' }); }
    finally { setReading(false); }
  }

  async function send() {
    setBusy(true);
    try {
      const r = await api('join', { method: 'POST', body: { name: name || nameKn, name_kn: nameKn || null, category: cat, phone, lat: pin.lat, lng: pin.lng, accuracy: acc, photo, device: deviceId() } });
      const pending = { id: r.id, ticket: r.ticket, phone, name: name || nameKn, name_kn: nameKn, photo };
      savePending(pending); vibrate([20, 40, 20]); onSent(pending);
    } catch (e) { toast({ title: t('error'), body: e.message, tone: 'bad' }); }
    finally { setBusy(false); }
  }

  const canNext = step === 1 ? !!pin && gps !== 'finding' : step === 2 ? !!(name.trim() || nameKn.trim()) && !reading : /^[6-9]\d{9}$/.test(phone);
  const back = () => { document.activeElement?.blur?.(); if (step === 1) onBack(); else setStep(step - 1); };

  return (
    <main className="mx-auto flex min-h-[100dvh] max-w-md flex-col bg-d-bg px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-[max(40px,env(safe-area-inset-top))] text-fg">
      <div className="flex items-center gap-3">
        <button onClick={back} aria-label="Back" className="grid h-11 w-11 place-items-center rounded-full bg-d-1 shadow-e1 active:bg-d-2"><Icon name="ArrowLeft" size={20} /></button>
        <div className="min-w-0 flex-1">
          <div className="text-[13px] font-semibold text-fg-3">{t('ak_title')} · {t('ak_step', { n: step })}</div>
          <div className="mt-1.5 flex gap-1.5">{[1, 2, 3].map((i) => <span key={i} className={`h-1.5 flex-1 rounded-full transition ${i <= step ? 'bg-pr' : 'bg-d-2'}`} />)}</div>
        </div>
      </div>

      <AnimatePresence mode="wait">
        <motion.section key={step} initial={{ opacity: 0, x: 24 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -24 }} transition={{ duration: 0.2 }} className="flex flex-1 flex-col">
          {step === 1 && (
            <>
              <h1 className="mt-7 text-[25px] font-bold leading-tight">{t('ak_where')}</h1>
              <p className="mt-1.5 text-[14.5px] text-fg-2">{pin ? t('ak_drag') : t('ak_where_s')}</p>
              {pin ? (
                <div className="mt-4">
                  <PinMap at={at} onMove={setPin} far={gps === 'off'} />
                  <div className="mt-2.5 flex items-center justify-between text-[13px] text-fg-3">
                    <span>{gps === 'off' ? t('ak_gps_off') : acc ? t('ak_acc', { m: acc }) : ''}</span>
                    <button onClick={locate} className="flex h-9 items-center gap-1.5 rounded-full bg-d-1 px-3 font-semibold text-fg shadow-e1"><Icon name="LocateFixed" size={15} />GPS</button>
                  </div>
                </div>
              ) : (
                <button onClick={locate} disabled={gps === 'finding'} className="mt-8 flex aspect-square w-full flex-col items-center justify-center gap-4 rounded-[32px] bg-sky text-fg active:scale-[.98]">
                  <span className="relative grid h-24 w-24 place-items-center rounded-full bg-pr text-white">
                    {gps === 'finding' && <span className="absolute inset-0 animate-ping rounded-full bg-pr/40" />}
                    <Icon name={gps === 'finding' ? 'Loader2' : 'MapPin'} size={40} className={gps === 'finding' ? 'animate-spin' : ''} />
                  </span>
                  <span className="text-[20px] font-bold">{gps === 'finding' ? t('ak_finding') : t('ak_here')}</span>
                </button>
              )}
            </>
          )}

          {step === 2 && (
            <>
              <h1 className="mt-7 text-[25px] font-bold leading-tight">{t('ak_board')}</h1>
              <p className="mt-1.5 text-[14.5px] text-fg-2">{t('ak_board_s')}</p>
              {photo ? (
                <div className="relative mt-4 overflow-hidden rounded-[24px] bg-d-2">
                  <img src={photo} alt="" className="h-48 w-full object-cover" />
                  {reading && (
                    <div className="absolute inset-0 grid place-items-center bg-black/35 text-white">
                      <motion.span className="absolute inset-x-0 h-0.5 bg-white/90 shadow-[0_0_12px_white]" animate={{ top: ['8%', '92%', '8%'] }} transition={{ duration: 2.2, repeat: Infinity, ease: 'easeInOut' }} />
                      <span className="rounded-full bg-black/50 px-3.5 py-1.5 text-[14px] font-semibold">{t('ak_reading')}</span>
                    </div>
                  )}
                  {!reading && <button onClick={board} className="absolute bottom-3 right-3 flex h-10 items-center gap-1.5 rounded-full bg-white/95 px-3.5 text-[13.5px] font-semibold text-fg shadow-e1"><Icon name="Camera" size={16} />{t('ak_again')}</button>}
                </div>
              ) : (
                <button onClick={board} className="mt-4 flex h-44 w-full flex-col items-center justify-center gap-3 rounded-[24px] bg-sky active:scale-[.98]">
                  <span className="grid h-16 w-16 place-items-center rounded-full bg-pr text-white"><Icon name="Camera" size={28} /></span>
                  <span className="text-[17px] font-bold">{t('ak_board_btn')}</span>
                </button>
              )}
              {(photo && !reading) || typing || name || nameKn ? (
                <div className="mt-4 space-y-2.5">
                  <label className="block">
                    <span className="text-[12.5px] font-semibold text-fg-3">{t('ak_name')}</span>
                    <input value={name} onChange={(e) => setName(e.target.value)} placeholder="Sri Ganesh Stores" className="mt-1 h-12 w-full rounded-2xl bg-d-1 px-4 text-[17px] font-semibold ring-1 ring-black/[.08] focus:outline-none focus:ring-2 focus:ring-pr" />
                  </label>
                  <label className="block">
                    <span className="text-[12.5px] font-semibold text-fg-3">{t('ak_name_kn')}</span>
                    <input value={nameKn} onChange={(e) => setNameKn(e.target.value)} placeholder="ಶ್ರೀ ಗಣೇಶ ಸ್ಟೋರ್ಸ್" className="mt-1 h-12 w-full rounded-2xl bg-d-1 px-4 font-kn text-[17px] font-semibold ring-1 ring-black/[.08] focus:outline-none focus:ring-2 focus:ring-pr" />
                  </label>
                </div>
              ) : !photo && (
                <button onClick={() => setTyping(true)} className="mt-3 h-11 text-[14px] font-semibold text-fg-2 underline underline-offset-4">{t('ak_no_board')}</button>
              )}
              <div className="mt-5 text-[13px] font-semibold text-fg-3">{t('ak_type')}</div>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {CATS.map((c) => (
                  <button key={c} onClick={() => setCat(c)} className={`flex flex-col items-center gap-1 rounded-2xl py-3 text-[13px] font-semibold transition ${cat === c ? 'bg-pr text-white' : 'bg-d-1 ring-1 ring-black/[.07]'}`}>
                    <Icon name={CAT_ICON[c]} size={20} />{t(`cat_${c}`)}
                  </button>
                ))}
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <h1 className="mt-7 text-[25px] font-bold leading-tight">{t('ak_phone')}</h1>
              <p className="mt-1.5 text-[14.5px] text-fg-2">{t('ak_phone_s')}</p>
              <div className="mt-6 flex items-center gap-2 rounded-[22px] bg-d-1 px-4 ring-2 ring-pr">
                <span className="text-[20px] font-semibold text-fg-3">+91</span>
                <input autoFocus value={phone.replace(/(\d{5})(\d{1,5})/, '$1 $2')} onChange={(e) => setPhone(e.target.value.replace(/\D/g, '').slice(0, 10))}
                  inputMode="numeric" placeholder="98765 43210" className="num h-16 min-w-0 flex-1 bg-transparent text-[26px] font-bold tracking-wide focus:outline-none" />
              </div>
              <div className="mt-5 flex items-center gap-3 rounded-[20px] bg-sky-pale p-3.5">
                {photo ? <img src={photo} alt="" className="h-12 w-12 rounded-xl object-cover" /> : <span className="grid h-12 w-12 place-items-center rounded-xl bg-d-1"><Icon name="Store" size={20} /></span>}
                <div className="min-w-0">
                  <div className="truncate text-[15.5px] font-bold">{nameKn || name}</div>
                  <div className="truncate text-[12.5px] text-fg-3">{t(`cat_${cat}`)}{acc ? ` · ${t('ak_acc', { m: acc })}` : ''}</div>
                </div>
              </div>
            </>
          )}
        </motion.section>
      </AnimatePresence>

      <button disabled={!canNext || busy} onClick={() => { document.activeElement?.blur?.(); if (step < 3) setStep(step + 1); else send(); }}
        className="dbtn-white mt-6 h-14 w-full text-[17px]">
        {busy ? <Icon name="Loader2" size={20} className="animate-spin" /> : step < 3 ? <>{t('ak_next')}<Icon name="ArrowRight" size={19} /></> : <><Icon name="Send" size={18} />{t('ak_send')}</>}
      </button>
    </main>
  );
}

// ------------------------------------------------------------------ waiting

export function AskWaiting({ req, onApproved, onAgain }) {
  const { t } = useT();
  const toast = useToast();
  const [st, setSt] = useState({ status: 'waiting' });
  const [ask, setAsk] = useState(false);

  useEffect(() => {
    let dead = false, timer;
    const check = async () => {
      try {
        const r = await api(`join/${req.id}`, { method: 'POST', body: { ticket: req.ticket } });
        if (dead) return;
        setSt(r);
        if (r.status === 'approved' && r.slug) { onApproved(r); return; }
        if (r.status === 'cancelled') { savePending(null); onAgain(); return; }
      } catch (e) {
        if (e.status === 401 || /not found/i.test(e.message)) { savePending(null); onAgain(); return; }
      }
      timer = setTimeout(check, document.hidden ? 15000 : 4000);
    };
    check();
    return () => { dead = true; clearTimeout(timer); };
  }, [req.id]); // eslint-disable-line react-hooks/exhaustive-deps

  async function cancel() {
    try { await api(`join/${req.id}`, { method: 'POST', body: { ticket: req.ticket, cancel: true } }); } catch (e) { toast({ title: t('error'), body: e.message, tone: 'bad' }); return; }
    savePending(null); onAgain();
  }

  const rejected = st.status === 'rejected';
  const phone = String(req.phone || '').replace(/(\d{5})(\d{5})/, '$1 $2');
  return (
    <main className="mx-auto flex min-h-[100dvh] max-w-md flex-col bg-d-bg px-6 pb-[max(24px,env(safe-area-inset-bottom))] pt-[max(48px,env(safe-area-inset-top))] text-fg">
      <div className="overflow-hidden rounded-[28px] bg-d-1 ring-1 ring-black/[.07]">
        {req.photo ? <img src={req.photo} alt="" className="h-40 w-full object-cover" /> : <div className="grid h-28 place-items-center bg-sky"><Icon name="Store" size={36} /></div>}
        <div className="p-5">
          <div className="text-[20px] font-bold leading-tight">{req.name_kn || req.name}</div>
          {req.name_kn && req.name && <div className="text-[14px] text-fg-3">{req.name}</div>}
        </div>
      </div>

      {rejected ? (
        <>
          <h1 className="mt-8 text-[24px] font-bold">{t('ak_rejected')}</h1>
          {st.note && <p className="mt-2 text-[15px] text-fg-2">{st.note}</p>}
          <button onClick={() => { savePending(null); onAgain(true); }} className="dbtn-white mt-auto h-14 w-full text-[17px]"><Icon name="RotateCw" size={18} />{t('ak_retry')}</button>
        </>
      ) : (
        <>
          <h1 className="mt-8 text-[26px] font-bold">{t('ak_wait_t')}</h1>
          <p className="mt-2 text-[15px] leading-snug text-fg-2">{t('ak_wait_s', { p: phone })}</p>
          <ol className="mt-7 space-y-0">
            {[['ak_s1', 'done'], ['ak_s2', 'now'], ['ak_s3', 'next']].map(([k, s], i) => (
              <li key={k} className="flex gap-3.5">
                <div className="flex flex-col items-center">
                  <span className={`grid h-9 w-9 place-items-center rounded-full ${s === 'done' ? 'bg-pr text-white' : s === 'now' ? 'bg-sky text-fg' : 'bg-d-2 text-fg-3'}`}>
                    {s === 'done' ? <Icon name="Check" size={18} strokeWidth={2.6} /> : s === 'now' ? <Icon name="PhoneIncoming" size={17} className="animate-pulse" /> : <Icon name="Store" size={16} />}
                  </span>
                  {i < 2 && <span className="h-7 w-0.5 bg-d-2" />}
                </div>
                <span className={`pt-1.5 text-[16px] ${s === 'next' ? 'text-fg-3' : 'font-semibold'}`}>{t(k)}</span>
              </li>
            ))}
          </ol>
          <button onClick={() => setAsk(true)} className="mt-auto h-12 text-[14px] font-semibold text-fg-3">{t('ak_cancel')}</button>
        </>
      )}

      {ask && (
        <div className="fixed inset-0 z-50 flex items-end bg-black/30" onClick={() => setAsk(false)}>
          <div className="mx-auto w-full max-w-md rounded-t-[28px] bg-d-1 p-6 pb-[max(20px,env(safe-area-inset-bottom))]" onClick={(e) => e.stopPropagation()}>
            <div className="text-[19px] font-bold">{t('ak_cancel_q')}</div>
            <div className="mt-5 flex gap-2.5">
              <button onClick={() => setAsk(false)} className="dbtn-dark h-12 flex-1 text-[15px]">{t('cancel')}</button>
              <button onClick={cancel} className="dbtn h-12 flex-1 bg-fg text-[15px] text-white">{t('ak_cancel')}</button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
