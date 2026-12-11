'use client';
import { useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { motion, AnimatePresence } from 'framer-motion';
import { Camera, Newspaper, Home, LayoutGrid, Users, Check, X, Play, Pause, Wifi, WifiOff, AlertTriangle, BookOpen } from 'lucide-react';
import { PhoneShell, Toast } from '../../../../v2/ui/Shell';
import { ItemArt, ShopFront } from '../../../../v2/ui/Art';
import Rangoli from '../../../../v2/ui/Rangoli';
import ChitFlow from '../../../../v2/ui/Chit';
import { MY_SHOP_ID, shopById, itemById, formatQty, ITEMS } from '../../../../v2/data';
import { useLoop, emit } from '../../../../v2/loop';
import { canListen, listenOnce, micLevel, speak, stopSpeaking, matchItem } from '../../../../v2/speech';

const SHOP = shopById(MY_SHOP_ID);
// Demo numbers for "today" before this session's bills.
const BASE = { sales: 1240, bills: 17, baaki: 3450, baakiPeople: 6 };
const CAP = { sugar: 25, parleg: 60, tea: 3000, dal: 20, milk: 30, coil: 20, elbow: 40, tape: 30 };
const JAR_FILL = { sugar: '#FFFFFF', parleg: '#F2C230', tea: '#5B3A1E', dal: '#E9A912', milk: '#DDEBFA', coil: '#7DBF8E' };

export default function ShopPage() {
  const [tab, setTab] = useState('home');
  const [overlay, setOverlay] = useState(null); // chit | voice | news
  const [reservations, setReservations] = useState([]);
  const [online, setOnline] = useState(true);
  const [note, setNote] = useState(null);
  const [state] = useLoop((event) => {
    if (event.type === 'reserve' && event.payload.shopId === MY_SHOP_ID) {
      setReservations((r) => [{ id: event.id, itemId: event.payload.itemId }, ...r]);
    }
    if (event.type === 'ask') {
      setNote({ kn: `ಒಬ್ಬರು ${itemById(event.payload.itemId)?.kn} ಕೇಳಿದರು`, en: 'Someone nearby just asked for this' });
      setTimeout(() => setNote(null), 2600);
    }
  });

  useEffect(() => {
    const up = () => setOnline(navigator.onLine);
    up();
    window.addEventListener('online', up);
    window.addEventListener('offline', up);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', up);
    };
  }, []);

  const myStock = state.stock[MY_SHOP_ID] || {};
  const sales = BASE.sales + state.stats.salesRupees;
  const bills = BASE.bills + state.stats.bills;

  function commitBill(rows, total) {
    emit('bill', { shopId: MY_SHOP_ID, total, items: rows.map((r) => ({ itemId: r.itemId, qty: r.qty })) }, (s) => {
      for (const r of rows) {
        const st = s.stock[MY_SHOP_ID][r.itemId];
        if (st) {
          st.qty = Math.max(0, st.qty - r.qty);
          st.min = 0;
        }
      }
      s.stats.salesRupees += total;
      s.stats.bills += 1;
    });
  }

  function stocked(itemId) {
    emit('stocked', { shopId: MY_SHOP_ID, itemId }, (s) => {
      s.stock[MY_SHOP_ID][itemId] = { qty: CAP[itemId] || 10, min: 0 };
      s.requests = s.requests.filter((q) => q.itemId !== itemId);
    });
  }

  function answerReserve(r, yes) {
    if (yes) emit('reserve-ok', { shopId: MY_SHOP_ID, itemId: r.itemId });
    setReservations((list) => list.filter((x) => x.id !== r.id));
  }

  return (
    <PhoneShell>
      <Toast show={!!note} tone="turmeric">
        <p className="font-display text-[17px] font-bold">{note?.kn}</p>
        <p className="text-[12px] opacity-80">{note?.en}</p>
      </Toast>

      {/* Painted signboard */}
      <div className="px-4 pt-4">
        <div className="relative overflow-hidden rounded-2xl bg-ld-turmeric px-4 py-3 ld-board">
          <div className="flex items-center gap-3">
            <ShopFront category="kirana" size={52} />
            <div className="min-w-0 flex-1">
              <Link href="/v2" className="block font-display text-[24px] font-extrabold leading-none">
                {SHOP.kn}
              </Link>
              <p className="mt-1 text-[12px] font-semibold text-ld-ink/70">ಕಲ್ಲಹಳ್ಳಿ · {SHOP.en}</p>
            </div>
            <span className={`flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-bold ${online ? 'bg-ld-leaf text-white' : 'bg-ld-kumkum text-white'}`}>
              {online ? <Wifi className="h-3.5 w-3.5" /> : <WifiOff className="h-3.5 w-3.5" />}
              {online ? 'ಆನ್‌ಲೈನ್' : 'ಉಳಿಸಿದೆ'}
            </span>
          </div>
        </div>
      </div>

      <div className="flex-1 overflow-y-auto px-4 pb-28 pt-4 ld-noscroll">
        {tab === 'home' && (
          <>
            <div className="grid grid-cols-3 gap-2">
              {[
                { kn: 'ಇಂದಿನ ವ್ಯಾಪಾರ', en: 'Sales today', v: `₹${sales.toLocaleString('en-IN')}` },
                { kn: 'ಬಿಲ್', en: 'Bills', v: bills },
                { kn: 'ಬಾಕಿ', en: 'Dues', v: `₹${BASE.baaki.toLocaleString('en-IN')}`, red: true },
              ].map((t) => (
                <div key={t.kn} className="rounded-2xl border-2 border-ld-ink bg-ld-card px-2.5 py-2">
                  <p className="text-[12px] font-semibold leading-tight text-ld-inksoft">{t.kn}</p>
                  <motion.p key={String(t.v)} initial={{ scale: 1.25 }} animate={{ scale: 1 }} className={`font-display text-[21px] font-extrabold leading-tight ${t.red ? 'text-ld-kumkum' : ''}`}>
                    {t.v}
                  </motion.p>
                </div>
              ))}
            </div>

            {/* Three big actions. One tap each. */}
            <div className="mt-4 flex flex-col gap-3">
              <motion.button whileTap={{ scale: 0.98 }} onClick={() => setOverlay('chit')} className="flex items-center gap-4 rounded-3xl bg-ld-ink p-4 text-left text-white ld-board">
                <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl bg-ld-turmeric">
                  <Camera className="h-9 w-9 text-ld-ink" strokeWidth={2.3} />
                </span>
                <span className="flex-1">
                  <span className="block font-display text-[25px] font-extrabold leading-none">ಚೀಟಿ ಫೋಟೋ</span>
                  <span className="mt-1 block text-[13px] text-white/75">Snap the chit. Bill and stock done.</span>
                </span>
              </motion.button>
              <div className="grid grid-cols-2 gap-3">
                <motion.button whileTap={{ scale: 0.97 }} onClick={() => setOverlay('voice')} className="flex flex-col items-start rounded-3xl bg-ld-card p-4 text-left ld-board-sm">
                  <span className="-ml-1 -mt-1 h-12 w-12">
                    <Rangoli level={0.15} size={48} />
                  </span>
                  <span className="mt-2 font-display text-[21px] font-extrabold leading-none">ಮಾತಾಡಿ</span>
                  <span className="mt-1 text-[12px] text-ld-inksoft">Speak a sale or khata</span>
                </motion.button>
                <motion.button whileTap={{ scale: 0.97 }} onClick={() => setOverlay('news')} className="flex flex-col items-start rounded-3xl bg-ld-card p-4 text-left ld-board-sm">
                  <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-ld-kumkumsoft">
                    <Newspaper className="h-6 w-6 text-ld-kumkum" />
                  </span>
                  <span className="mt-2 font-display text-[21px] font-extrabold leading-none">ಇಂದಿನ ಸುದ್ದಿ</span>
                  <span className="mt-1 text-[12px] text-ld-inksoft">Your shop news, 1 min</span>
                </motion.button>
              </div>
            </div>

            {/* Someone is coming: keep it aside? */}
            <AnimatePresence>
              {reservations.map((r) => (
                <motion.div key={r.id} initial={{ x: 60, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: -60, opacity: 0 }} className="mt-4 rounded-3xl bg-ld-turmericsoft p-4 ld-board-sm">
                  <p className="font-display text-[19px] font-bold leading-snug">ಒಬ್ಬರು ಬರುತ್ತಿದ್ದಾರೆ – {itemById(r.itemId)?.kn} ಎತ್ತಿಡಲೇ?</p>
                  <p className="text-[12px] text-ld-inksoft">A customer is on the way. Keep it aside for 2 hours?</p>
                  <div className="mt-3 grid grid-cols-2 gap-3">
                    <button onClick={() => answerReserve(r, true)} className="rounded-2xl bg-ld-leaf py-3 font-display text-[19px] font-extrabold text-white ld-board-sm">
                      ಹೌದು
                    </button>
                    <button onClick={() => answerReserve(r, false)} className="rounded-2xl border-2 border-ld-ink bg-ld-card py-3 font-display text-[19px] font-bold">
                      ಇಲ್ಲ
                    </button>
                  </div>
                </motion.div>
              ))}
            </AnimatePresence>

            {/* Demand from nearby customers */}
            <div className="mt-5">
              <div className="flex items-center gap-2">
                <Users className="h-5 w-5 text-ld-kumkum" />
                <p className="font-display text-[19px] font-bold">ಊರಿನವರು ಕೇಳುತ್ತಿದ್ದಾರೆ</p>
              </div>
              <p className="text-[12px] text-ld-inkfaint">People nearby asked for these. Nobody near has them.</p>
              <div className="mt-2 flex flex-col gap-2">
                {state.requests.length === 0 && <p className="rounded-2xl border-2 border-dashed border-ld-line p-4 text-center text-[14px] text-ld-inksoft">ಈಗ ಯಾವ ಕೇಳಿಕೆಯೂ ಇಲ್ಲ · No requests right now</p>}
                <AnimatePresence>
                  {state.requests.map((q) => {
                    const it = itemById(q.itemId);
                    return (
                      <motion.div
                        key={q.itemId}
                        layout
                        initial={{ opacity: 0, y: 10 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.9 }}
                        className="flex items-center gap-3 rounded-2xl border-2 border-ld-ink bg-ld-card p-3"
                      >
                        <ItemArt art={it.art} size={44} />
                        <div className="min-w-0 flex-1">
                          <p className="font-display text-[17px] font-bold leading-tight">{it.kn}</p>
                          <motion.p key={q.count} initial={{ scale: 1.3, color: '#C2272D' }} animate={{ scale: 1, color: '#4B5587' }} className="origin-left text-[14px] font-semibold">
                            {q.count} ಜನ ಕೇಳಿದರು · {q.count} asked
                          </motion.p>
                        </div>
                        <button onClick={() => stocked(q.itemId)} className="rounded-xl bg-ld-turmeric px-3 py-2 text-center font-display text-[14px] font-bold leading-tight ld-board-sm">
                          ತಂದಿದ್ದೇನೆ
                          <span className="block text-[10px] font-semibold">I have it now</span>
                        </button>
                      </motion.div>
                    );
                  })}
                </AnimatePresence>
              </div>
            </div>
          </>
        )}

        {tab === 'shelf' && <Shelf stock={myStock} />}
      </div>

      {/* Bottom bar: two places only */}
      <div className="absolute inset-x-0 bottom-0 z-30 border-t-2 border-ld-ink bg-ld-card px-6 pb-4 pt-2">
        <div className="grid grid-cols-2 gap-2">
          {[
            { id: 'home', kn: 'ಮನೆ', en: 'Home', Icon: Home },
            { id: 'shelf', kn: 'ಕಪಾಟು', en: 'Shelf', Icon: LayoutGrid },
          ].map(({ id, kn, en, Icon }) => (
            <button key={id} onClick={() => setTab(id)} className={`flex items-center justify-center gap-2 rounded-2xl py-2.5 ${tab === id ? 'bg-ld-turmeric ld-board-sm' : ''}`}>
              <Icon className="h-6 w-6" />
              <span className="font-display text-[18px] font-bold leading-none">{kn}</span>
              <span className="text-[11px] text-ld-inksoft">{en}</span>
            </button>
          ))}
        </div>
      </div>

      <AnimatePresence>
        {overlay === 'chit' && <ChitFlow stock={myStock} onClose={() => setOverlay(null)} onCommit={commitBill} />}
        {overlay === 'voice' && <VoiceDesk onClose={() => setOverlay(null)} />}
        {overlay === 'news' && <NewsPaper state={state} onClose={() => setOverlay(null)} />}
      </AnimatePresence>
    </PhoneShell>
  );
}

/* ---------------- Shelf: stock as glass jars ---------------- */
function Jar({ itemId, qty, min }) {
  const it = itemById(itemId);
  const cap = CAP[itemId] || 20;
  const level = Math.max(0, Math.min(1, qty / cap));
  const low = level > 0 && level < 0.25;
  const empty = qty <= 0;
  const h = 62 * level;
  return (
    <div className="flex flex-col items-center">
      <div className="relative">
      <svg viewBox="0 0 80 100" width="84" height="104" aria-hidden="true">
        <defs>
          <clipPath id={`jar-${itemId}`}>
            <path d="M14 26h52v62a8 8 0 01-8 8H22a8 8 0 01-8-8z" />
          </clipPath>
        </defs>
        <rect x="18" y="8" width="44" height="12" rx="3" fill={empty ? '#C2272D' : '#1F2A5C'} />
        <rect x="16" y="18" width="48" height="8" rx="2" fill="#4B5587" />
        <path d="M14 26h52v62a8 8 0 01-8 8H22a8 8 0 01-8-8z" fill="#EEF3F2" opacity=".7" />
        <motion.rect
          clipPath={`url(#jar-${itemId})`}
          x="14"
          width="52"
          initial={false}
          animate={{ y: 96 - h, height: h }}
          transition={{ type: 'spring', stiffness: 80, damping: 16 }}
          fill={low || empty ? '#E58A87' : JAR_FILL[itemId] || '#E9A912'}
        />
        <path d="M14 26h52v62a8 8 0 01-8 8H22a8 8 0 01-8-8z" fill="none" stroke="#1F2A5C" strokeWidth="2.5" />
        <path d="M22 34v40" stroke="#FFFFFF" strokeWidth="4" strokeLinecap="round" opacity=".7" />
        <rect x="24" y="50" width="32" height="20" rx="3" fill="#FFFBF2" stroke="#1F2A5C" strokeWidth="1.6" />
      </svg>
        <span className="absolute left-1/2 top-[52px] -translate-x-1/2">
          <ItemArt art={it.art} size={20} />
        </span>
      </div>
      <p className="mt-1 text-center font-display text-[15px] font-bold leading-tight">{it.kn}</p>
      <p className={`text-[12px] font-semibold ${empty || low ? 'text-ld-kumkum' : 'text-ld-inksoft'}`}>{empty ? 'ಖಾಲಿ · empty' : low ? `ಕಡಿಮೆ · ${formatQty(it, qty)}` : formatQty(it, qty)}</p>
      <p className="text-[10px] text-ld-inkfaint">{min < 1 ? 'ಈಗ ತಾನೇ' : `${min} ನಿಮಿಷ ಹಿಂದೆ`}</p>
    </div>
  );
}

function Shelf({ stock }) {
  const [checked, setChecked] = useState(false);
  return (
    <div>
      {/* The AI notices stock that does not add up */}
      {!checked && (
        <div className="rounded-3xl bg-ld-kumkumsoft p-4 ld-board-sm">
          <div className="flex items-start gap-2">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-ld-kumkum" />
            <div>
              <p className="font-display text-[17px] font-bold leading-snug">ಹಾಲು: ದಿನಾ ಸುಮಾರು 12 ಪ್ಯಾಕೆಟ್ ಹೋಗುತ್ತೆ, ಇಂದು 2 ಮಾತ್ರ ಬಿಲ್ ಆಗಿದೆ. ಸ್ಟಾಕ್ ಸರಿ ಇದೆಯಾ?</p>
              <p className="mt-1 text-[12px] text-ld-inksoft">Milk usually sells about 12 a day; only 2 billed today. Is the stock right?</p>
            </div>
          </div>
          <div className="mt-3 grid grid-cols-2 gap-2">
            <button onClick={() => setChecked(true)} className="rounded-xl bg-ld-card py-2.5 font-display text-[16px] font-bold ld-board-sm">
              ಸರಿ ಇದೆ
            </button>
            <button onClick={() => setChecked(true)} className="rounded-xl bg-ld-kumkum py-2.5 font-display text-[16px] font-bold text-white ld-board-sm">
              ಸರಿಪಡಿಸಿ
            </button>
          </div>
        </div>
      )}
      <p className="mt-5 font-display text-[19px] font-bold">ನನ್ನ ಕಪಾಟು</p>
      <p className="text-[12px] text-ld-inkfaint">Your shelf. Jars empty as you bill. No counting.</p>
      <div className="mt-3 rounded-3xl bg-[#E7D5B3] p-3 ld-board-sm">
        <div className="grid grid-cols-3 gap-y-3">
          {Object.entries(stock).map(([id, st]) => (
            <Jar key={id} itemId={id} qty={st.qty} min={st.min} />
          ))}
        </div>
      </div>
    </div>
  );
}

/* ---------------- Voice desk: speak a sale, a khata entry or "khali" ---------------- */
function VoiceDesk({ onClose }) {
  const [level, setLevel] = useState(0);
  const [mode, setMode] = useState('idle'); // idle | listen | confirm | done
  const [heard, setHeard] = useState('');
  const [action, setAction] = useState(null);
  const stopMic = useRef(null);

  useEffect(() => () => {
    stopSpeaking();
    if (stopMic.current) stopMic.current();
  }, []);

  function understand(text) {
    const t = text.toLowerCase();
    const num = (t.match(/\d+/) || [])[0];
    const isKhata = /ಬಾಕಿ|baaki|baki|ಉದ್ರಿ|udri|udhaar|udhar|ಸಾಲ|saala|khata|ಖಾತೆ/.test(t);
    const isEmpty = /ಖಾಲಿ|khali|ಮುಗಿದಿದೆ|ಮುಗೀತು|ಮುಗಿಯಿತು|mugid|illa|ಇಲ್ಲ|finished|over/.test(t);
    const item = matchItem(text);
    if (isKhata && num) {
      const words = text.split(/\s+/).filter((w) => !/\d/.test(w) && !/ಬಾಕಿ|baaki|baki|ಉದ್ರಿ|udri|udhaar|udhar|ಸಾಲ|saala|khata|ಖಾತೆ|ರೂಪಾಯಿ|rupees|rs/i.test(w));
      const name = words[0] || 'ಗ್ರಾಹಕ';
      return { type: 'khata', name, amount: Number(num), kn: `${name} ಖಾತೆಗೆ ₹${num} ಬರೆಯಲೇ?`, en: `Write ₹${num} to ${name}'s khata?` };
    }
    if (isEmpty && item) return { type: 'empty', item, kn: `${item.kn} ಖಾಲಿ ಅಂತ ಹಾಕಲೇ?`, en: `Mark ${item.en} as finished?` };
    return null;
  }

  async function start(sample) {
    stopSpeaking();
    let text = sample;
    if (!text) {
      if (!canListen()) {
        setHeard('Voice not available here. Tap an example below.');
        return;
      }
      setMode('listen');
      setHeard('');
      try {
        stopMic.current = await micLevel(setLevel);
      } catch {
        /* rangoli only */
      }
      try {
        text = await listenOnce('kn-IN', { onInterim: setHeard });
      } catch {
        text = '';
      }
      if (stopMic.current) stopMic.current();
      stopMic.current = null;
      setLevel(0);
    }
    setHeard(text);
    const a = understand(text || '');
    if (!a) {
      setMode('idle');
      setAction({ type: 'unknown' });
      return;
    }
    setAction(a);
    setMode('confirm');
    let t = 0;
    const id = setInterval(() => {
      t += 0.35;
      setLevel(Math.abs(Math.sin(t)) * 0.7);
    }, 60);
    speak(a.kn, { onEnd: () => (clearInterval(id), setLevel(0)) }) || setTimeout(() => (clearInterval(id), setLevel(0)), 1600);
  }

  function yes() {
    if (action.type === 'empty') {
      emit('stock-out', { shopId: MY_SHOP_ID, itemId: action.item.id }, (s) => {
        if (s.stock[MY_SHOP_ID][action.item.id]) s.stock[MY_SHOP_ID][action.item.id] = { qty: 0, min: 0 };
      });
    } else if (action.type === 'khata') {
      emit('khata', { shopId: MY_SHOP_ID, name: action.name, amount: action.amount });
    }
    setMode('done');
  }

  return (
    <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 260, damping: 30 }} className="ld-paper absolute inset-0 z-40 flex flex-col px-5 pb-8 pt-4">
      <div className="flex items-center justify-between">
        <p className="font-display text-[20px] font-bold">ಮಾತಾಡಿ</p>
        <button onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-ld-ink bg-ld-card" aria-label="Close">
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="flex flex-1 flex-col items-center justify-center">
        <button onClick={() => mode !== 'listen' && start()} aria-label="Speak">
          <Rangoli level={level} mode={mode === 'confirm' ? 'speak' : 'listen'} size={230} />
        </button>
        <p className="mt-3 font-display text-[22px] font-bold">
          {mode === 'listen' ? 'ಕೇಳುತ್ತಿದ್ದೇನೆ…' : mode === 'confirm' ? action.kn : mode === 'done' ? 'ಆಯ್ತು! ಬರೆದಿದೆ.' : 'ರಂಗೋಲಿ ಒತ್ತಿ, ಮಾತಾಡಿ'}
        </p>
        <p className="text-center text-[13px] text-ld-inkfaint">
          {mode === 'confirm' ? action.en : mode === 'done' ? 'Done. Saved.' : mode === 'listen' ? 'Listening' : 'Tap the rangoli and speak'}
        </p>
        {heard && <p className="mt-4 text-center font-display text-[20px] font-bold text-ld-kumkum">&ldquo;{heard}&rdquo;</p>}
        {action?.type === 'unknown' && mode === 'idle' && <p className="mt-2 text-[14px] text-ld-inksoft">ಅರ್ಥ ಆಗಲಿಲ್ಲ, ಮತ್ತೆ ಹೇಳಿ · Didn&apos;t understand, say it again</p>}
      </div>

      {mode === 'confirm' && (
        <div className="grid grid-cols-[1fr_auto] gap-3">
          <button onClick={yes} className="flex items-center justify-center gap-2 rounded-2xl bg-ld-leaf py-4 font-display text-[22px] font-extrabold text-white ld-board ld-press">
            <Check className="h-7 w-7" strokeWidth={3} /> ಹೌದು
          </button>
          <button onClick={() => (setMode('idle'), setAction(null))} className="rounded-2xl border-2 border-ld-ink bg-ld-card px-6 font-display text-[18px] font-bold">
            ಬೇಡ
          </button>
        </div>
      )}
      {mode === 'done' && (
        <button onClick={onClose} className="rounded-2xl bg-ld-turmeric py-4 font-display text-[20px] font-extrabold ld-board-sm">
          ಮುಗಿಯಿತು · Done
        </button>
      )}
      {(mode === 'idle' || mode === 'done') && (
        <div className="mt-4">
          <p className="text-[12px] text-ld-inkfaint">ಉದಾಹರಣೆ · Try saying</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {['ರವಿ 200 ಬಾಕಿ', 'ಸಕ್ಕರೆ ಖಾಲಿ', 'Suresh 150 udhaar'].map((s) => (
              <button key={s} onClick={() => start(s)} className="rounded-full border-2 border-ld-ink bg-ld-card px-3 py-1.5 font-display text-[15px] font-bold">
                {s}
              </button>
            ))}
          </div>
        </div>
      )}
    </motion.div>
  );
}

/* ---------------- Today's news: Angadi Vaarthe ---------------- */
function NewsPaper({ state, onClose }) {
  const stock = state.stock[MY_SHOP_ID] || {};
  const low = Object.entries(stock)
    .filter(([id, s]) => s.qty > 0 && s.qty / (CAP[id] || 20) < 0.25)
    .map(([id]) => itemById(id));
  const empty = Object.entries(stock)
    .filter(([, s]) => s.qty <= 0)
    .map(([id]) => itemById(id));
  const reqs = state.requests;
  const date = new Date().toLocaleDateString('kn-IN', { weekday: 'long', day: 'numeric', month: 'long' });

  const stories = [
    { kn: 'ಈ ವಾರ ₹2,340 ವ್ಯಾಪಾರ ನಿಮ್ಮ ಅಂಗಡಿ ದಾಟಿ ಹೋಯಿತು', en: 'This week ₹2,340 of sales walked past your shop', big: true },
    ...reqs.map((q) => ({ kn: `${itemById(q.itemId).kn}: ${q.count} ಜನ ಕೇಳಿದರು, ಊರಲ್ಲಿ ಯಾರ ಬಳಿಯೂ ಇಲ್ಲ`, en: `${q.count} people asked for ${itemById(q.itemId).en}. Nobody nearby has it.` })),
    ...(empty.length ? [{ kn: `ಖಾಲಿ ಆಗಿದೆ: ${empty.map((i) => i.kn).join(', ')}`, en: `Finished: ${empty.map((i) => i.en).join(', ')}` }] : []),
    ...(low.length ? [{ kn: `ಕಡಿಮೆ ಇದೆ, ತರಿಸಿ: ${low.map((i) => i.kn).join(', ')}`, en: `Running low, reorder: ${low.map((i) => i.en).join(', ')}` }] : []),
    { kn: `ಬಾಕಿ: ₹${BASE.baaki.toLocaleString('en-IN')}, ${BASE.baakiPeople} ಜನ. ರವಿ 12 ದಿನದಿಂದ ಕೊಟ್ಟಿಲ್ಲ`, en: `Dues ₹3,450 from 6 people. Ravi has not paid for 12 days.` },
    { kn: 'ಮುಂದಿನ ವಾರ ಗಣೇಶ ಹಬ್ಬ: ಬೆಲ್ಲ, ಕಡಲೆ, ತೆಂಗಿನಕಾಯಿ ಹೆಚ್ಚು ಹೋಗುತ್ತೆ', en: 'Festival next week: jaggery, gram and coconut will sell more' },
  ];
  const script = stories.map((s) => s.kn);
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(-1);
  const timer = useRef(null);

  function stop() {
    setPlaying(false);
    setAt(-1);
    stopSpeaking();
    clearTimeout(timer.current);
  }

  function play() {
    if (playing) return stop();
    setPlaying(true);
    let i = 0;
    const next = () => {
      if (i >= script.length) return stop();
      setAt(i);
      const ok = speak(script[i], {
        onEnd: (spoken) => {
          if (spoken) {
            i++;
            timer.current = setTimeout(next, 250);
          }
        },
      });
      if (!ok) {
        // No Kannada voice on this device: show the reading pace without audio.
        timer.current = setTimeout(() => {
          i++;
          next();
        }, 2600);
      }
    };
    next();
  }

  useEffect(() => () => stop(), []);

  return (
    <motion.div initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', stiffness: 240, damping: 30 }} className="absolute inset-0 z-40 flex flex-col bg-[#F4EEDF]">
      <div className="flex items-center justify-between px-4 pt-3">
        <p className="text-[12px] font-semibold text-ld-inksoft">{date}</p>
        <button onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-ld-ink bg-ld-card" aria-label="Close">
          <X className="h-5 w-5" />
        </button>
      </div>
      <div className="flex-1 overflow-y-auto px-5 pb-32 ld-noscroll">
        <motion.div initial={{ clipPath: 'inset(0 0 100% 0)' }} animate={{ clipPath: 'inset(0 0 0% 0)' }} transition={{ duration: 0.8, ease: 'easeOut' }} className="border-b-[3px] border-t-[5px] border-double border-ld-ink py-2 text-center">
          <p className="font-knserif text-[42px] font-black leading-none">ಅಂಗಡಿ ವಾರ್ತೆ</p>
          <p className="mt-1 text-[11px] font-semibold uppercase tracking-[0.25em] text-ld-inksoft">Angadi Vaarthe · {SHOP.en}</p>
        </motion.div>
        {stories.map((s, i) => (
          <motion.div
            key={i}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.5 + i * 0.18 }}
            className={`border-b border-ld-line py-3 transition-colors ${at === i ? 'rounded-xl bg-ld-turmericsoft px-2' : ''}`}
          >
            <p className={`font-knserif font-black leading-snug ${s.big ? 'text-[26px]' : 'text-[18px]'}`}>{s.kn}</p>
            <p className="mt-1 text-[12px] text-ld-inksoft">{s.en}</p>
          </motion.div>
        ))}
        <p className="mt-3 text-[10px] text-ld-inkfaint">Demo: sales-missed, dues and festival lines are sample data. Requests and stock are live.</p>
      </div>
      <div className="absolute inset-x-0 bottom-0 border-t-2 border-ld-ink bg-ld-card px-5 pb-6 pt-3">
        <button onClick={play} className="flex w-full items-center justify-center gap-3 rounded-2xl bg-ld-kumkum py-4 font-display text-[21px] font-extrabold text-white ld-board ld-press">
          {playing ? <Pause className="h-7 w-7" /> : <Play className="h-7 w-7" />}
          {playing ? 'ನಿಲ್ಲಿಸಿ' : 'ಕೇಳಿ · 1 ನಿಮಿಷ'}
        </button>
        <p className="mt-1 text-center text-[11px] text-ld-inkfaint">Real build: Aisiri&apos;s Kannada voice (ElevenLabs), and you can ask back</p>
      </div>
    </motion.div>
  );
}
