'use client';
// Stage view for the pitch: customer phone, shopkeeper phone, and the data loop live
// in the middle on a night map of the SIT Tumakuru area.
import { useEffect, useState } from 'react';
import dynamic from 'next/dynamic';
import { motion, AnimatePresence } from 'framer-motion';
import { RotateCcw, Search, Store, ArrowRight, ArrowLeft } from 'lucide-react';
import { Logo } from '../../../../v2/ui/Shell';
import { HOME, RINGS, SHOPS, MY_SHOP_ID, SIT, itemById, shopById } from '../../../../v2/data';
import { useLoop, resetDemo } from '../../../../v2/loop';

const VillageMap = dynamic(() => import('../../../../v2/ui/VillageMap'), { ssr: false });

const PLACES = [
  ...RINGS.map((r) => ({ kn: r.placeKn, en: r.placeEn, lat: r.center.lat, lng: r.center.lng, offset: r.id === 1 ? [0, 34] : [0, -22] })),
  { kn: 'SIT', en: 'Siddaganga Institute of Technology', lat: SIT.lat, lng: SIT.lng, offset: [0, 0] },
];

const C = { turmeric: '#E9A912', kumkum: '#E8545A', leaf: '#4FC27E' };

// What each event means, in words for the audience. dir: 'up' = customer -> shops, 'down' = shops -> customer.
function describe(e) {
  const it = itemById(e.payload.itemId);
  const shop = shopById(e.payload.shopId);
  switch (e.type) {
    case 'search':
      return e.payload.found
        ? { dir: 'down', color: C.turmeric, kn: `${it?.kn} ಹುಡುಕಿದರು → ${shop?.kn}`, en: `Search: ${it?.en}. Found at ${shop?.en}${e.payload.kmSaved ? `, ${e.payload.kmSaved} km saved` : ''}` }
        : { dir: 'up', color: C.kumkum, kn: `${it?.kn} ಎಲ್ಲೂ ಸಿಗಲಿಲ್ಲ`, en: `Search: ${it?.en}. Not in any shop yet` };
    case 'ask':
      return { dir: 'up', color: C.kumkum, kn: `${it?.kn} ಬೇಕು ಅಂತ ಅಂಗಡಿಗಳಿಗೆ ಹೇಳಿದರು`, en: `Demand sent to nearby shops: ${it?.en}` };
    case 'stocked':
      return { dir: 'down', color: C.leaf, kn: `${shop?.kn} ${it?.kn} ತಂದರು`, en: `${shop?.en} stocked ${it?.en}. Customers who asked are told` };
    case 'bill':
      return { dir: 'down', color: C.turmeric, kn: `${shop?.kn}: ಚೀಟಿ ಫೋಟೋ ಬಿಲ್ ₹${e.payload.total}`, en: `Chit photo bill ₹${e.payload.total}. Stock updated for customers` };
    case 'reserve':
      return { dir: 'up', color: C.turmeric, kn: `${it?.kn} ಎತ್ತಿಡಿ ಅಂತ ಕೇಳಿದರು`, en: `Customer asked ${shop?.en} to keep ${it?.en} aside` };
    case 'reserve-ok':
      return { dir: 'down', color: C.leaf, kn: 'ಅಂಗಡಿ ಎತ್ತಿಟ್ಟಿತು', en: 'Shop kept it aside. Trip is sure' };
    case 'stock-out':
      return { dir: 'down', color: C.kumkum, kn: `${shop?.kn}: ${it?.kn} ಖಾಲಿ`, en: `${shop?.en} said ${it?.en} is finished. Customers won't go for nothing` };
    case 'khata':
      return { dir: null, color: C.turmeric, kn: `ಖಾತೆ: ${e.payload.name} ₹${e.payload.amount}`, en: `Khata by voice: ${e.payload.name} ₹${e.payload.amount}` };
    default:
      return null;
  }
}

export default function Stage() {
  const [scale, setScale] = useState(0.8);
  const [pulses, setPulses] = useState([]);
  const [arcs, setArcs] = useState([]);
  const [lastDir, setLastDir] = useState(null);

  const [state] = useLoop((e) => {
    const d = describe(e);
    if (!d) return;
    setLastDir(d.dir);
    const shop = shopById(e.payload.shopId);
    const P = [];
    const A = [];
    if (e.type === 'search') {
      P.push({ id: `${e.id}-h`, lat: HOME.lat, lng: HOME.lng, color: d.color });
      if (shop) A.push({ id: `${e.id}-a`, from: HOME, to: shop, color: C.turmeric });
    }
    if (e.type === 'ask') {
      const it = itemById(e.payload.itemId);
      SHOPS.filter((s) => s.category === it?.category).forEach((s, i) => A.push({ id: `${e.id}-${i}`, from: HOME, to: s, color: C.kumkum }));
      P.push({ id: `${e.id}-h`, lat: HOME.lat, lng: HOME.lng, color: C.kumkum });
    }
    if (e.type === 'stocked' && shop) {
      P.push({ id: `${e.id}-s`, lat: shop.lat, lng: shop.lng, color: C.leaf });
      A.push({ id: `${e.id}-a`, from: shop, to: HOME, color: C.leaf });
    }
    if ((e.type === 'bill' || e.type === 'stock-out' || e.type === 'reserve-ok') && shop) P.push({ id: `${e.id}-s`, lat: shop.lat, lng: shop.lng, color: d.color });
    if (e.type === 'reserve' && shop) A.push({ id: `${e.id}-a`, from: HOME, to: shop, color: C.turmeric });
    if (P.length) setPulses((p) => [...p, ...P].slice(-30));
    if (A.length) setArcs((a) => [...a, ...A].slice(-30));
  });

  useEffect(() => {
    const fit = () => setScale(Math.min(1, (window.innerHeight - 120) / 844));
    fit();
    window.addEventListener('resize', fit);
    return () => window.removeEventListener('resize', fit);
  }, []);

  const feed = state.events.map((e) => ({ e, d: describe(e) })).filter((x) => x.d).slice(0, 6);
  const st = state.stats;
  const phoneW = 390 * scale;
  const phoneH = 844 * scale;

  return (
    <div className="min-h-screen bg-ld-night text-ld-paper">
      <div className="flex items-center justify-between px-8 pb-3 pt-5">
        <div className="flex items-center gap-4">
          <Logo small />
          <div>
            <p className="font-display text-[26px] font-extrabold leading-none">ತುಮಕೂರು ಲೈವ್</p>
            <p className="text-[12px] text-ld-paper/60">Tumkur live · shops and customers around SIT, connected</p>
          </div>
          <span className="ml-2 flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[12px] font-semibold">
            <span className="h-2 w-2 animate-pulse rounded-full bg-[#4FC27E]" /> live
          </span>
        </div>
        <button onClick={() => (resetDemo(), window.location.reload())} className="flex items-center gap-2 rounded-full bg-white/10 px-4 py-2 text-[13px] font-semibold hover:bg-white/15">
          <RotateCcw className="h-4 w-4" /> Reset demo
        </button>
      </div>

      <div className="flex items-start justify-center gap-6 px-6 pb-6">
        <PhoneFrame label="ಗ್ರಾಹಕ · Customer in Kallahalli" src="/v2/customer?embed=1" w={phoneW} h={phoneH} scale={scale} />

        <div className="flex min-w-[420px] max-w-[640px] flex-1 flex-col gap-4" style={{ height: phoneH + 30 }}>
          <div className="relative flex-1 overflow-hidden rounded-3xl border border-white/10">
            <VillageMap variant="night" home={HOME} shops={SHOPS} places={PLACES} pulses={pulses} arcs={arcs} interactive fitPadding={60} />
          </div>

          {/* The loop: customers <-> shops */}
          <div className="rounded-3xl border border-white/10 bg-white/[0.04] p-4">
            <div className="flex items-center justify-between gap-3">
              <LoopNode icon={<Search className="h-5 w-5" />} kn="ಗ್ರಾಹಕರು" en="Customers" />
              <div className="flex flex-1 flex-col gap-2">
                <LoopArrow active={lastDir === 'up'} color={C.kumkum} kn="ಏನು ಬೇಕು ಅನ್ನೋ ಬೇಡಿಕೆ" en="what people need" dir="right" />
                <LoopArrow active={lastDir === 'down'} color={C.leaf} kn="ಯಾರ ಬಳಿ ಇದೆ ಅನ್ನೋ ಸ್ಟಾಕ್" en="who has it" dir="left" />
              </div>
              <LoopNode icon={<Store className="h-5 w-5" />} kn="ಅಂಗಡಿಗಳು" en="Shops" />
            </div>
          </div>

          <div className="grid grid-cols-4 gap-3">
            <Counter v={st.searches} kn="ಹುಡುಕಾಟ" en="searches" />
            <Counter v={`${st.kmSaved}`} kn="ಕಿ.ಮೀ ಉಳಿತಾಯ" en="km of travel saved" />
            <Counter v={`₹${st.salesRupees}`} kn="ಚೀಟಿ ಬಿಲ್" en={`${st.bills} bills, no typing`} />
            <Counter v={st.requests} kn="ಬೇಡಿಕೆ" en="requests to shops" />
          </div>

          <div className="h-[180px] overflow-hidden rounded-3xl border border-white/10 bg-white/[0.04] p-3">
            <AnimatePresence initial={false}>
              {feed.length === 0 && <p className="p-3 text-[14px] text-ld-paper/50">Search on the customer phone or snap a chit on the shop phone. The loop shows up here.</p>}
              {feed.map(({ e, d }) => (
                <motion.div key={e.id} layout initial={{ opacity: 0, y: -16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex items-center gap-3 border-b border-white/5 py-1.5 last:border-0">
                  <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: d.color }} />
                  <span className="min-w-0 flex-1 truncate">
                    <span className="font-display text-[15px] font-bold">{d.kn}</span>
                    <span className="ml-2 text-[12px] text-ld-paper/55">{d.en}</span>
                  </span>
                </motion.div>
              ))}
            </AnimatePresence>
          </div>
        </div>

        <PhoneFrame label={`ಅಂಗಡಿ · ${shopById(MY_SHOP_ID).en}`} src="/v2/shop?embed=1" w={phoneW} h={phoneH} scale={scale} />
      </div>
    </div>
  );
}

function PhoneFrame({ label, src, w, h, scale }) {
  return (
    <div className="flex shrink-0 flex-col items-center gap-2">
      <p className="text-[13px] font-semibold text-ld-paper/70">{label}</p>
      <div className="overflow-hidden rounded-[38px] border-[8px] border-[#0A0F2C] bg-ld-paper shadow-[0_30px_60px_rgba(0,0,0,.45)]" style={{ width: w + 16, height: h + 16 }}>
        <iframe src={src} title={label} style={{ width: 390, height: 844, transform: `scale(${scale})`, transformOrigin: 'top left', border: 0 }} allow="microphone" />
      </div>
    </div>
  );
}

function LoopNode({ icon, kn, en }) {
  return (
    <div className="flex w-[96px] flex-col items-center rounded-2xl bg-white/10 px-2 py-2 text-center">
      {icon}
      <p className="mt-1 font-display text-[16px] font-bold leading-none">{kn}</p>
      <p className="text-[10px] text-ld-paper/55">{en}</p>
    </div>
  );
}

function LoopArrow({ active, color, kn, en, dir }) {
  return (
    <div className="relative flex items-center gap-2 overflow-hidden rounded-full px-3 py-1.5" style={{ background: active ? `${color}33` : 'rgba(255,255,255,.04)' }}>
      {dir === 'left' && <ArrowLeft className="h-4 w-4 shrink-0" style={{ color }} />}
      <span className="flex-1 truncate text-center">
        <span className="font-display text-[14px] font-bold">{kn}</span>
        <span className="ml-1.5 text-[11px] text-ld-paper/55">{en}</span>
      </span>
      {dir === 'right' && <ArrowRight className="h-4 w-4 shrink-0" style={{ color }} />}
      {active && (
        <motion.span
          key={Math.random()}
          className="absolute top-1/2 h-2 w-2 -translate-y-1/2 rounded-full"
          style={{ background: color }}
          initial={{ left: dir === 'right' ? '0%' : '100%' }}
          animate={{ left: dir === 'right' ? '100%' : '0%' }}
          transition={{ duration: 1.1, ease: 'easeInOut' }}
        />
      )}
    </div>
  );
}

function Counter({ v, kn, en }) {
  return (
    <div className="rounded-2xl border border-white/10 bg-white/[0.04] px-3 py-2.5">
      <motion.p key={String(v)} initial={{ scale: 1.3, color: '#E9A912' }} animate={{ scale: 1, color: '#F6EFE1' }} className="origin-left font-display text-[26px] font-extrabold leading-none">
        {v}
      </motion.p>
      <p className="mt-1 font-display text-[13px] font-bold leading-tight">{kn}</p>
      <p className="text-[10px] text-ld-paper/55">{en}</p>
    </div>
  );
}
