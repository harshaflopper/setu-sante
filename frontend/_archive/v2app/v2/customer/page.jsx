'use client';
import { useEffect, useRef, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { Mic, Camera, Keyboard, MapPin, Phone, Navigation, ArrowLeft, Bus, Footprints, Bell, Check, X, Search } from 'lucide-react';
import { PhoneShell, Logo, Toast } from '../../../../v2/ui/Shell';
import { ItemArt, ShopFront } from '../../../../v2/ui/Art';
import Rangoli from '../../../../v2/ui/Rangoli';
import { HOME, RINGS, SHOPS, QUICK_ITEMS, MY_SHOP_ID, itemById, shopById, km, travel, freshness, formatQty } from '../../../../v2/data';
import { useLoop, emit } from '../../../../v2/loop';
import { canListen, listenOnce, micLevel, speak, stopSpeaking, matchItem } from '../../../../v2/speech';

const VillageMap = dynamic(() => import('../../../../v2/ui/VillageMap'), { ssr: false });

const PLACES = RINGS.map((r) => ({ kn: r.placeKn, en: r.placeEn, lat: r.center.lat, lng: r.center.lng, offset: r.id === 1 ? [0, 34] : [0, -22] }));
const TOWN_KM = km(HOME, RINGS[2].center);
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

const WHERE = {
  1: { kn: 'ನಿಮ್ಮ ಊರಲ್ಲೇ ಇದೆ', en: 'Right here in your village' },
  2: { kn: 'ಪಕ್ಕದ ಊರು ಕ್ಯಾತಸಂದ್ರದಲ್ಲಿ ಇದೆ', en: 'In the next village, Kyatasandra' },
  3: { kn: 'ತುಮಕೂರು ಪೇಟೆಯಲ್ಲಿ ಇದೆ', en: 'In Tumakuru town' },
};

export default function CustomerPage() {
  const [phase, setPhase] = useState('home'); // home | listen | search | result | none
  const [item, setItem] = useState(null);
  const [heard, setHeard] = useState('');
  const [level, setLevel] = useState(0);
  const [ringStep, setRingStep] = useState(0);
  const [ringResult, setRingResult] = useState({}); // ringId -> 'checking' | 'found' | 'missing' | 'skip'
  const [statuses, setStatuses] = useState({});
  const [ringKm, setRingKm] = useState(0);
  const [result, setResult] = useState(null);
  const [focus, setFocus] = useState(null);
  const [route, setRoute] = useState(null);
  const [typing, setTyping] = useState(false);
  const [typed, setTyped] = useState('');
  const [note, setNote] = useState(null);
  const [asked, setAsked] = useState(false);
  const [reserve, setReserve] = useState(null); // null | 'sent' | 'kept'
  const [arrived, setArrived] = useState(null);
  const runId = useRef(0);
  const stopMic = useRef(null);
  const myAsks = useRef(new Set());

  const [state] = useLoop((event) => {
    if (event.type === 'stocked' && myAsks.current.has(event.payload.itemId)) {
      setArrived(event.payload);
    }
    if (event.type === 'reserve-ok') setReserve('kept');
  });

  useEffect(() => () => {
    stopSpeaking();
    if (stopMic.current) stopMic.current();
  }, []);

  function flash(kn, en, tone = 'turmeric') {
    setNote({ kn, en, tone });
    setTimeout(() => setNote(null), 2800);
  }

  async function startListening() {
    if (!canListen()) {
      flash('ಈ ಫೋನಿನಲ್ಲಿ ಮಾತು ಕೇಳಲು ಆಗುತ್ತಿಲ್ಲ. ಕೆಳಗಿನ ಚಿತ್ರ ಒತ್ತಿ.', 'Voice not available here. Tap a picture below.');
      return;
    }
    stopSpeaking();
    setHeard('');
    setPhase('listen');
    try {
      stopMic.current = await micLevel(setLevel);
    } catch {
      /* level is only for the rangoli */
    }
    let text = '';
    try {
      text = await listenOnce('kn-IN', { onInterim: setHeard });
    } catch {
      text = '';
    }
    if (stopMic.current) stopMic.current();
    stopMic.current = null;
    setLevel(0);
    setHeard(text);
    const found = matchItem(text);
    if (found) {
      await wait(500);
      runSearch(found);
    } else {
      setPhase('home');
      flash(text ? `"${text}" – ಅರ್ಥ ಆಗಲಿಲ್ಲ. ಮತ್ತೆ ಹೇಳಿ.` : 'ಏನೂ ಕೇಳಿಸಲಿಲ್ಲ. ಮತ್ತೆ ಹೇಳಿ.', text ? "Didn't catch that. Say it again." : "Didn't hear anything. Try again.");
    }
  }

  async function runSearch(it) {
    const id = ++runId.current;
    stopSpeaking();
    setItem(it);
    setResult(null);
    setRoute(null);
    setFocus(null);
    setAsked(false);
    setReserve(null);
    setRingStep(0);
    setRingResult({});
    setStatuses({});
    setRingKm(0);
    setPhase('search');
    await wait(900); // let the map paint

    let found = null;
    for (const ring of RINGS) {
      if (runId.current !== id) return;
      setRingStep(ring.id);
      setRingKm(ring.radiusKm);
      setRingResult((r) => ({ ...r, [ring.id]: 'checking' }));
      const shops = SHOPS.filter((s) => s.ring === ring.id);
      for (const s of shops) {
        setStatuses((st) => ({ ...st, [s.id]: 'checking' }));
        await wait(220);
      }
      await wait(650);
      const hits = [];
      for (const s of shops) {
        const st = state.stock[s.id]?.[it.id];
        const has = st && st.qty > 0;
        if (has) hits.push({ shop: s, stock: st, dist: km(HOME, s) });
        setStatuses((x) => ({ ...x, [s.id]: has ? 'found' : 'missing' }));
      }
      await wait(350);
      if (hits.length) {
        hits.sort((a, b) => a.dist - b.dist || a.stock.min - b.stock.min);
        found = { ...hits[0], ring: ring.id };
        setRingResult((r) => ({ ...r, [ring.id]: 'found' }));
        // Later rings: no need to go there.
        const later = RINGS.filter((r) => r.id > ring.id);
        setRingResult((r) => ({ ...r, ...Object.fromEntries(later.map((l) => [l.id, 'skip'])) }));
        setStatuses((x) => {
          const n = { ...x, [found.shop.id]: 'best' };
          SHOPS.filter((s) => s.ring > ring.id).forEach((s) => (n[s.id] = 'dim'));
          return n;
        });
        break;
      }
      setRingResult((r) => ({ ...r, [ring.id]: 'missing' }));
    }
    if (runId.current !== id) return;

    // Other shops further away that also have it.
    const others = SHOPS.filter((s) => (!found || s.id !== found.shop.id) && state.stock[s.id]?.[it.id]?.qty > 0).map((s) => ({ shop: s, dist: km(HOME, s), stock: state.stock[s.id][it.id] }));

    if (!found) {
      emit('search', { itemId: it.id, found: false }, (s) => {
        s.stats.searches += 1;
      });
      setPhase('none');
      speak(`${it.kn} ಯಾವ ಅಂಗಡಿಯಲ್ಲೂ ಸಿಗಲಿಲ್ಲ. ಅಂಗಡಿಗಳಿಗೆ ಕೇಳೋಣವೇ?`);
      return;
    }
    const tr = travel(found.dist);
    const saved = found.ring < 3 ? Math.max(0, Math.round((TOWN_KM - found.dist) * 2 * 10) / 10) : 0;
    const res = { ...found, travel: tr, fresh: freshness(found.stock.min), saved, others };
    emit('search', { itemId: it.id, found: true, shopId: found.shop.id, ring: found.ring, kmSaved: saved }, (s) => {
      s.stats.searches += 1;
      s.stats.kmSaved = Math.round((s.stats.kmSaved + saved) * 10) / 10;
    });
    await wait(500);
    setResult(res);
    setFocus({ lat: (HOME.lat + found.shop.lat) / 2, lng: (HOME.lng + found.shop.lng) / 2, zoom: found.ring === 1 ? 15.2 : found.ring === 2 ? 13.4 : 11.9 });
    setRoute({ from: HOME, to: found.shop });
    setPhase('result');
    speak(`ಸಿಕ್ಕಿತು! ${found.shop.kn}. ${found.shop.landmarkKn}. ${tr.kn}.`);
  }

  function askShops() {
    myAsks.current.add(item.id);
    emit('ask', { itemId: item.id, village: HOME.en }, (s) => {
      const r = s.requests.find((q) => q.itemId === item.id);
      if (r) r.count += 1;
      else s.requests.unshift({ itemId: item.id, count: 1 });
      s.stats.requests += 1;
    });
    setAsked(true);
    speak('ಹೇಳಿದ್ದೇವೆ. ಬಂದ ತಕ್ಷಣ ನಿಮಗೆ ತಿಳಿಸುತ್ತೇವೆ.');
  }

  function keepForMe() {
    emit('reserve', { itemId: item.id, shopId: result.shop.id });
    setReserve('sent');
  }

  function backHome() {
    runId.current++;
    stopSpeaking();
    setPhase('home');
    setItem(null);
    setResult(null);
  }

  const showMap = phase === 'search' || phase === 'result' || phase === 'none';

  return (
    <PhoneShell>
      <Toast show={!!note} tone={note?.tone}>
        <p className="font-display text-[17px] font-bold leading-snug">{note?.kn}</p>
        <p className="text-[12px] opacity-80">{note?.en}</p>
      </Toast>

      {/* The item somebody asked for has arrived */}
      <Toast show={!!arrived} tone="leaf">
        {arrived && (
          <button
            className="flex w-full items-center gap-3 text-left"
            onClick={() => {
              const it = itemById(arrived.itemId);
              setArrived(null);
              runSearch(it);
            }}
          >
            <Bell className="h-7 w-7 shrink-0" />
            <span className="flex-1">
              <span className="block font-display text-[18px] font-extrabold leading-tight">ಈಗ ಸಿಗುತ್ತೆ! {itemById(arrived.itemId)?.kn}</span>
              <span className="block text-[13px] opacity-90">
                {shopById(arrived.shopId)?.kn} · Now available. Tap to see.
              </span>
            </span>
          </button>
        )}
      </Toast>

      <AnimatePresence mode="wait">
        {phase === 'home' && (
          <motion.div key="home" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, y: -10 }} className="flex flex-1 flex-col px-5 pb-6 pt-5">
            <div className="flex items-center justify-between">
              <Link href="/v2">
                <Logo small />
              </Link>
              <span className="flex items-center gap-1.5 rounded-full border-2 border-ld-ink bg-ld-card px-3 py-1 text-[14px] font-semibold">
                <MapPin className="h-4 w-4 text-ld-kumkum" />
                {HOME.kn}
              </span>
            </div>

            <h1 className="mt-7 font-display text-[34px] font-extrabold leading-none">ನಮಸ್ಕಾರ!</h1>
            <p className="mt-2 font-display text-[22px] font-semibold leading-snug text-ld-inksoft">
              ಏನು ಬೇಕು? <span className="text-ld-ink">ಹೇಳಿ ಸಾಕು.</span>
            </p>
            <p className="text-[13px] text-ld-inkfaint">What do you need? Just say it.</p>

            <div className="mt-8 flex flex-col items-center">
              <motion.button
                whileTap={{ scale: 0.94 }}
                onClick={startListening}
                className="relative flex h-40 w-40 items-center justify-center rounded-full bg-ld-turmeric ld-board"
                aria-label="Speak"
              >
                <span className="absolute inset-0 animate-ping rounded-full bg-ld-turmeric opacity-20" />
                <Mic className="h-16 w-16 text-ld-ink" strokeWidth={2.4} />
              </motion.button>
              <p className="mt-4 font-display text-[22px] font-bold">ಮಾತಾಡಿ</p>
              <p className="text-[13px] text-ld-inkfaint">Tap and speak</p>
              <div className="mt-4 flex gap-3">
                <button
                  onClick={() => flash('ಫೋಟೋ ಹುಡುಕಾಟ ಮುಂದಿನ ಆವೃತ್ತಿಯಲ್ಲಿ', 'Photo search comes in the next build')}
                  className="flex items-center gap-2 rounded-full border-2 border-ld-ink bg-ld-card px-4 py-2 text-[15px] font-semibold"
                >
                  <Camera className="h-5 w-5" /> ಫೋಟೋ
                </button>
                <button onClick={() => setTyping(true)} className="flex items-center gap-2 rounded-full border-2 border-ld-ink bg-ld-card px-4 py-2 text-[15px] font-semibold">
                  <Keyboard className="h-5 w-5" /> ಬರೆಯಿರಿ
                </button>
              </div>
            </div>

            <div className="mt-8">
              <p className="font-display text-[18px] font-bold">ಊರಿನವರು ಹೆಚ್ಚು ಹುಡುಕಿದ್ದು</p>
              <p className="text-[12px] text-ld-inkfaint">Most searched near you</p>
              <div className="mt-3 grid grid-cols-3 gap-3">
                {QUICK_ITEMS.map((id, i) => {
                  const it = itemById(id);
                  return (
                    <motion.button
                      key={id}
                      initial={{ y: 14, opacity: 0 }}
                      animate={{ y: 0, opacity: 1 }}
                      transition={{ delay: 0.05 * i }}
                      whileTap={{ scale: 0.95 }}
                      onClick={() => runSearch(it)}
                      className="flex flex-col items-center rounded-2xl border-2 border-ld-ink bg-ld-card px-1 pb-2 pt-3"
                    >
                      <ItemArt art={it.art} size={46} />
                      <span className="mt-1 text-center font-display text-[14px] font-bold leading-tight">{it.kn}</span>
                    </motion.button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        )}

        {phase === 'listen' && (
          <motion.div key="listen" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="flex flex-1 flex-col items-center justify-center px-6">
            <Rangoli level={level} mode="listen" size={250} />
            <p className="mt-6 font-display text-[24px] font-bold">ಕೇಳುತ್ತಿದ್ದೇನೆ…</p>
            <p className="text-[13px] text-ld-inkfaint">Listening. Say it in Kannada, any way you like.</p>
            <p className="mt-6 min-h-[64px] text-center font-display text-[26px] font-bold text-ld-kumkum">{heard}</p>
            <button onClick={() => listenOnce.stop && listenOnce.stop()} className="mt-4 rounded-full border-2 border-ld-ink bg-ld-card px-5 py-2 font-semibold">
              ಆಯ್ತು · Done
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {showMap && item && (
        <div className="flex flex-1 flex-col">
          <div className="flex items-center gap-3 px-4 pb-3 pt-4">
            <button onClick={backHome} className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-ld-ink bg-ld-card" aria-label="Back">
              <ArrowLeft className="h-5 w-5" />
            </button>
            <div className="flex flex-1 items-center gap-2 rounded-2xl border-2 border-ld-ink bg-ld-card px-3 py-1.5">
              <ItemArt art={item.art} size={36} />
              <div className="leading-tight">
                <p className="font-display text-[18px] font-bold">{item.kn}</p>
                <p className="text-[11px] text-ld-inkfaint">{item.en}</p>
              </div>
            </div>
          </div>

          <div className="relative mx-4 h-[38dvh] min-h-[250px] overflow-hidden rounded-3xl ld-board-sm">
            <VillageMap home={HOME} shops={SHOPS} statuses={statuses} places={PLACES} ringKm={ringKm} route={route} focus={focus} fitPadding={34} />
          </div>

          {/* Village ladder: your village -> next village -> town */}
          <div className="relative px-5 pt-5">
            {RINGS.map((ring, idx) => {
              const r = ringResult[ring.id];
              const active = ringStep === ring.id && r === 'checking';
              const shops = SHOPS.filter((s) => s.ring === ring.id);
              return (
                <div key={ring.id} className="relative flex gap-4 pb-5">
                  {idx < RINGS.length - 1 && <div className="absolute left-[19px] top-10 h-[calc(100%-30px)] w-[3px] rounded bg-ld-line" />}
                  <motion.div
                    animate={{ scale: active ? 1.15 : 1 }}
                    className={`relative z-10 flex h-10 w-10 shrink-0 items-center justify-center rounded-full border-[2.5px] border-ld-ink font-display text-[18px] font-extrabold ${
                      r === 'found' ? 'bg-ld-leaf text-white' : r === 'missing' ? 'bg-ld-kumkumsoft text-ld-kumkum' : r === 'checking' ? 'bg-ld-turmeric' : 'bg-ld-card text-ld-inkfaint'
                    }`}
                  >
                    {r === 'found' ? <Check className="h-5 w-5" strokeWidth={3} /> : r === 'missing' ? <X className="h-5 w-5" strokeWidth={3} /> : ring.id}
                  </motion.div>
                  <div className={`flex-1 transition-opacity ${r === 'skip' ? 'opacity-45' : ''}`}>
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="font-display text-[19px] font-bold leading-tight">{ring.kn}</p>
                      <span className="text-[13px] font-semibold">
                        {r === 'checking' && <span className="text-ld-inksoft">ನೋಡುತ್ತಿದೆ…</span>}
                        {r === 'found' && <span className="text-ld-leaf">ಸಿಕ್ಕಿತು!</span>}
                        {r === 'missing' && <span className="text-ld-kumkum">ಇಲ್ಲ</span>}
                        {r === 'skip' && <span className="text-ld-inksoft">ಹೋಗುವ ಅಗತ್ಯ ಇಲ್ಲ</span>}
                      </span>
                    </div>
                    <p className="text-[12px] text-ld-inkfaint">
                      {ring.placeKn} · {ring.placeEn} · {ring.en}
                    </p>
                    <div className="mt-1.5 flex gap-1.5">
                      {shops.map((s) => (
                        <span
                          key={s.id}
                          className={`rounded-lg border-2 border-ld-ink p-0.5 transition-all duration-300 ${
                            statuses[s.id] === 'found' || statuses[s.id] === 'best' ? 'bg-ld-turmericsoft' : 'bg-ld-card'
                          } ${statuses[s.id] === 'missing' || statuses[s.id] === 'dim' ? 'opacity-35 grayscale' : ''}`}
                        >
                          <ShopFront category={s.category} size={26} />
                        </span>
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Found: the answer, in words a villager uses */}
          <AnimatePresence>
            {phase === 'result' && result && (
              <motion.div
                key="result"
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%' }}
                transition={{ type: 'spring', stiffness: 260, damping: 30 }}
                className="absolute inset-x-0 bottom-0 z-30 max-h-[64dvh] overflow-y-auto rounded-t-[28px] border-t-[2.5px] border-ld-ink bg-ld-card px-5 pb-6 pt-3 shadow-[0_-10px_30px_rgba(31,42,92,.18)] ld-noscroll"
              >
                <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-ld-line" />
                <p className="font-display text-[30px] font-extrabold leading-none text-ld-leaf">ಸಿಕ್ಕಿತು!</p>
                <p className="mt-1 font-display text-[18px] font-bold">{WHERE[result.ring].kn}</p>
                <p className="text-[12px] text-ld-inkfaint">{WHERE[result.ring].en}</p>

                <div className="mt-4 flex items-center gap-3 rounded-2xl border-2 border-ld-ink bg-ld-paper p-3">
                  <ShopFront category={result.shop.category} size={58} />
                  <div className="min-w-0 flex-1">
                    <p className="font-display text-[20px] font-extrabold leading-tight">{result.shop.kn}</p>
                    <p className="text-[12px] text-ld-inksoft">
                      {result.shop.en} · ಮಾಲೀಕರು {result.shop.owner}
                    </p>
                  </div>
                </div>

                <div className="mt-3 flex items-start gap-2">
                  <MapPin className="mt-0.5 h-5 w-5 shrink-0 text-ld-kumkum" />
                  <div>
                    <p className="font-display text-[17px] font-bold leading-tight">{result.shop.landmarkKn}</p>
                    <p className="text-[12px] text-ld-inkfaint">{result.shop.landmarkEn}</p>
                  </div>
                </div>

                <div className="mt-3 flex flex-wrap gap-2">
                  <span className="flex items-center gap-1.5 rounded-full bg-ld-turmericsoft px-3 py-1.5 text-[14px] font-semibold">
                    {result.travel.mode === 'walk' ? <Footprints className="h-4 w-4" /> : <Bus className="h-4 w-4" />}
                    {result.travel.kn}
                    <span className="text-[11px] font-medium opacity-70">· {result.dist.toFixed(1)} km</span>
                  </span>
                  <span
                    className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-semibold ${
                      result.fresh.level === 'high' ? 'bg-ld-leafsoft text-ld-leaf' : result.fresh.level === 'medium' ? 'bg-ld-turmericsoft' : 'bg-ld-kumkumsoft text-ld-kumkum'
                    }`}
                  >
                    <span className={`h-2 w-2 rounded-full ${result.fresh.level === 'high' ? 'bg-ld-leaf' : result.fresh.level === 'medium' ? 'bg-ld-turmeric' : 'bg-ld-kumkum'}`} />
                    {result.fresh.kn}
                  </span>
                  <span className="rounded-full bg-ld-paper2 px-3 py-1.5 text-[13px] font-semibold">
                    {result.shop.showPrice ? `₹${item.price} / ${item.unit}` : 'ಬೆಲೆ ಅಂಗಡಿಯಲ್ಲಿ · price at shop'}
                  </span>
                </div>

                <motion.button
                  whileTap={{ scale: 0.97 }}
                  onClick={keepForMe}
                  disabled={!!reserve}
                  className={`mt-4 flex w-full items-center justify-center gap-2 rounded-2xl py-4 font-display text-[21px] font-extrabold ld-board ${
                    reserve === 'kept' ? 'bg-ld-leaf text-white' : 'bg-ld-turmeric'
                  }`}
                >
                  {reserve === 'kept' ? (
                    <>
                      <Check className="h-6 w-6" /> ಎತ್ತಿಟ್ಟಿದ್ದಾರೆ – 2 ಗಂಟೆ
                    </>
                  ) : reserve === 'sent' ? (
                    'ಅಂಗಡಿಗೆ ಹೇಳಿದ್ದೇವೆ…'
                  ) : (
                    'ನನಗಾಗಿ ಎತ್ತಿಡಿ'
                  )}
                </motion.button>
                <p className="mt-1 text-center text-[12px] text-ld-inkfaint">
                  {reserve === 'kept' ? 'The shop kept it aside for you, for 2 hours' : reserve === 'sent' ? (result.shop.id === MY_SHOP_ID ? 'Waiting for the shop to say yes' : 'Sent to the shop') : 'Ask the shop to keep it aside for you'}
                </p>

                <div className="mt-3 grid grid-cols-2 gap-3">
                  <a href={`tel:${result.shop.phone.replace(/\s/g, '')}`} className="flex items-center justify-center gap-2 rounded-2xl border-2 border-ld-ink bg-ld-card py-3 font-display text-[18px] font-bold">
                    <Phone className="h-5 w-5" /> ಕರೆ ಮಾಡಿ
                  </a>
                  <a
                    href={`https://www.google.com/maps/dir/?api=1&destination=${result.shop.lat},${result.shop.lng}`}
                    target="_blank"
                    rel="noreferrer"
                    className="flex items-center justify-center gap-2 rounded-2xl border-2 border-ld-ink bg-ld-card py-3 font-display text-[18px] font-bold"
                  >
                    <Navigation className="h-5 w-5" /> ದಾರಿ
                  </a>
                </div>

                {result.saved > 0 && (
                  <div className="mt-4 rounded-2xl bg-ld-leafsoft px-4 py-3">
                    <p className="font-display text-[16px] font-bold text-ld-leaf">ತುಮಕೂರಿಗೆ ಹೋಗಿ ಹುಡುಕುವ ಅಗತ್ಯ ಇಲ್ಲ</p>
                    <p className="text-[12px] text-ld-leaf/80">No trip to Tumakuru needed · about {result.saved} km saved</p>
                  </div>
                )}

                {result.others.length > 0 && (
                  <div className="mt-4">
                    <p className="text-[12px] font-semibold text-ld-inkfaint">ಇಲ್ಲೂ ಇದೆ · Also at</p>
                    {result.others.map((o) => (
                      <div key={o.shop.id} className="mt-1.5 flex items-center gap-2 text-[14px]">
                        <ShopFront category={o.shop.category} size={22} />
                        <span className="font-semibold">{o.shop.kn}</span>
                        <span className="text-ld-inkfaint">· {o.dist.toFixed(1)} km</span>
                      </div>
                    ))}
                  </div>
                )}

                <button onClick={backHome} className="mt-5 flex w-full items-center justify-center gap-2 py-2 text-[15px] font-semibold text-ld-inksoft">
                  <Search className="h-4 w-4" /> ಬೇರೆ ಏನಾದರೂ ಹುಡುಕಿ · Search something else
                </button>
              </motion.div>
            )}

            {phase === 'none' && (
              <motion.div
                key="none"
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%' }}
                transition={{ type: 'spring', stiffness: 260, damping: 30 }}
                className="absolute inset-x-0 bottom-0 z-30 rounded-t-[28px] border-t-[2.5px] border-ld-ink bg-ld-card px-5 pb-7 pt-3 shadow-[0_-10px_30px_rgba(31,42,92,.18)]"
              >
                <div className="mx-auto mb-3 h-1.5 w-12 rounded-full bg-ld-line" />
                <p className="font-display text-[24px] font-extrabold leading-tight text-ld-kumkum">ಯಾವ ಅಂಗಡಿಯಲ್ಲೂ ಇನ್ನೂ ಸಿಗಲಿಲ್ಲ</p>
                <p className="text-[12px] text-ld-inkfaint">Not in any shop near you yet</p>
                {!asked ? (
                  <>
                    <p className="mt-3 text-[15px] leading-snug">ಹತ್ತಿರದ ಅಂಗಡಿಗಳಿಗೆ ಹೇಳೋಣ. ಯಾರಾದರೂ ತಂದ ತಕ್ಷಣ ನಿಮಗೆ ತಿಳಿಸುತ್ತೇವೆ.</p>
                    <p className="text-[12px] text-ld-inkfaint">We tell nearby shops. The moment one brings it, you get told.</p>
                    <motion.button whileTap={{ scale: 0.97 }} onClick={askShops} className="mt-4 w-full rounded-2xl bg-ld-turmeric py-4 font-display text-[21px] font-extrabold ld-board">
                      ಅಂಗಡಿಗಳಿಗೆ ಕೇಳಿ
                    </motion.button>
                  </>
                ) : (
                  <motion.div initial={{ scale: 0.9, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} className="mt-4 flex items-center gap-3 rounded-2xl bg-ld-leafsoft p-4">
                    <Check className="h-8 w-8 text-ld-leaf" strokeWidth={3} />
                    <div>
                      <p className="font-display text-[18px] font-bold text-ld-leaf">ಹೇಳಿದ್ದೇವೆ!</p>
                      <p className="text-[13px] text-ld-leaf/80">Sent to {SHOPS.filter((s) => s.category === item.category).length} shops. You will be told when it arrives.</p>
                    </div>
                  </motion.div>
                )}
                <button onClick={backHome} className="mt-4 w-full py-2 text-[15px] font-semibold text-ld-inksoft">
                  ← ಹಿಂದೆ · Back
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}

      {/* Type instead of speaking */}
      <AnimatePresence>
        {typing && (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 z-40 flex items-end bg-ld-ink/40" onClick={() => setTyping(false)}>
            <motion.form
              initial={{ y: 200 }}
              animate={{ y: 0 }}
              exit={{ y: 200 }}
              onClick={(e) => e.stopPropagation()}
              onSubmit={(e) => {
                e.preventDefault();
                const it = matchItem(typed);
                setTyping(false);
                setTyped('');
                if (it) runSearch(it);
                else flash('ಅರ್ಥ ಆಗಲಿಲ್ಲ. ಕೆಳಗಿನ ಚಿತ್ರ ಒತ್ತಿ.', "Didn't understand. Tap a picture.");
              }}
              className="w-full rounded-t-[28px] bg-ld-card p-5"
            >
              <p className="font-display text-[20px] font-bold">ಏನು ಬೇಕು?</p>
              <input
                autoFocus
                value={typed}
                onChange={(e) => setTyped(e.target.value)}
                placeholder="ಸಕ್ಕರೆ / sakkare / pipe elbow"
                className="mt-3 w-full rounded-2xl border-2 border-ld-ink bg-ld-paper px-4 py-3 text-[18px] outline-none"
              />
              <button className="mt-3 w-full rounded-2xl bg-ld-turmeric py-3 font-display text-[19px] font-extrabold ld-board-sm">ಹುಡುಕಿ · Search</button>
            </motion.form>
          </motion.div>
        )}
      </AnimatePresence>
    </PhoneShell>
  );
}
