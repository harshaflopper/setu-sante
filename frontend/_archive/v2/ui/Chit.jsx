'use client';
// Hero moment 2: the handwritten chit comes alive and becomes a bill.
import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import QRCode from 'qrcode';
import { X, Check, BookOpen } from 'lucide-react';
import { ItemArt } from './Art';
import { SAMPLE_CHIT, itemById, formatQty } from '../data';

const wait = (ms) => new Promise((r) => setTimeout(r, ms));

function useCountUp(target, duration = 700) {
  const [v, setV] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start = performance.now();
    const a = from.current;
    let raf;
    const step = (t) => {
      const k = Math.min(1, (t - start) / duration);
      const e = 1 - Math.pow(1 - k, 3);
      setV(a + (target - a) * e);
      if (k < 1) raf = requestAnimationFrame(step);
      else from.current = target;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [target, duration]);
  return v;
}

function StockTick({ item, from, to, go }) {
  const v = useCountUp(go ? to : from, 900);
  const shown = item.unit === 'g' ? Math.round(v / 50) * 50 : Math.round(v);
  return (
    <span className={`text-[12px] font-semibold ${go ? 'text-ld-kumkum' : 'text-ld-inkfaint'}`}>
      ಸ್ಟಾಕ್ {formatQty(item, from)} → {formatQty(item, shown)}
    </span>
  );
}

export default function ChitFlow({ stock, onClose, onCommit }) {
  const [stage, setStage] = useState('camera'); // camera | flash | read | review | paid
  const [lit, setLit] = useState(-1);
  const [rows, setRows] = useState([]);
  const [scanning, setScanning] = useState(false);
  const [qr, setQr] = useState('');
  const [khata, setKhata] = useState(false);
  const lines = SAMPLE_CHIT.lines;
  const total = rows.reduce((s, r) => s + r.amount, 0);
  const shownTotal = useCountUp(total, 600);

  async function shoot() {
    setStage('flash');
    await wait(260);
    setStage('read');
    setScanning(true);
    await wait(1300);
    setScanning(false);
    for (let i = 0; i < lines.length; i++) {
      setLit(i);
      await wait(260);
      const ln = lines[i];
      const item = itemById(ln.itemId);
      const before = stock[ln.itemId]?.qty ?? 0;
      setRows((r) => [...r, { ...ln, item, amount: Math.round(ln.qty * item.price), before, after: Math.max(0, before - ln.qty) }]);
      await wait(380);
    }
    setLit(-1);
    await wait(250);
    setStage('review');
  }

  async function confirm() {
    const url = `upi://pay?pa=demo@upi&pn=${encodeURIComponent('Ramu Kirana')}&am=${total}&cu=INR&tn=${encodeURIComponent('LastDukan bill')}`;
    setQr(await QRCode.toDataURL(url, { margin: 1, width: 360, color: { dark: '#1F2A5C', light: '#FFFBF2' } }));
    onCommit(rows, total);
    setStage('paid');
  }

  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="absolute inset-0 z-40 flex flex-col overflow-hidden">
      {/* Camera */}
      {(stage === 'camera' || stage === 'flash') && (
        <div className="relative flex flex-1 flex-col items-center bg-[#0E1330] px-6 pb-8 pt-5 text-white">
          <div className="flex w-full items-center justify-between">
            <p className="font-display text-[20px] font-bold">ಚೀಟಿ ಫೋಟೋ</p>
            <button onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-full bg-white/10" aria-label="Close">
              <X className="h-5 w-5" />
            </button>
          </div>
          <p className="mt-1 text-center text-[15px] text-white/80">ಚೀಟಿಯನ್ನು ಚೌಕದೊಳಗೆ ಇಡಿ · Keep the chit inside the box</p>
          <div className="relative mt-6 flex flex-1 items-center justify-center">
            {['left-0 top-0 border-l-4 border-t-4', 'right-0 top-0 border-r-4 border-t-4', 'left-0 bottom-0 border-l-4 border-b-4', 'right-0 bottom-0 border-r-4 border-b-4'].map((c) => (
              <span key={c} className={`absolute h-9 w-9 rounded-sm border-ld-turmeric ${c}`} />
            ))}
            <div className="m-6 rotate-[-3deg] opacity-90">
              <ChitPaper lit={-1} scanning={false} />
            </div>
          </div>
          <button onClick={shoot} className="mt-6 flex h-20 w-20 items-center justify-center rounded-full border-4 border-white/70" aria-label="Take photo">
            <span className="h-14 w-14 rounded-full bg-white" />
          </button>
          <p className="mt-3 text-[11px] text-white/50">Prototype: sample chit. Reading a real photo with Gemini is the next build.</p>
          <AnimatePresence>{stage === 'flash' && <motion.div initial={{ opacity: 1 }} animate={{ opacity: 0 }} transition={{ duration: 0.3 }} className="absolute inset-0 bg-white" />}</AnimatePresence>
        </div>
      )}

      {/* Reading and bill */}
      {(stage === 'read' || stage === 'review' || stage === 'paid') && (
        <div className="ld-paper flex flex-1 flex-col overflow-y-auto px-5 pb-6 pt-4 ld-noscroll">
          <div className="flex items-center justify-between">
            <p className="font-display text-[20px] font-bold">{stage === 'read' ? 'ಓದುತ್ತಿದ್ದೇನೆ…' : stage === 'review' ? 'ಸರಿ ಇದೆಯಾ?' : 'ಬಿಲ್ ಆಯ್ತು!'}</p>
            <button onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-full border-2 border-ld-ink bg-ld-card" aria-label="Close">
              <X className="h-5 w-5" />
            </button>
          </div>

          <>
            {stage !== 'paid' ? (
              <motion.div key="bill">
                <motion.div layout className="mt-3 flex justify-center">
                  <motion.div animate={{ scale: stage === 'review' ? 0.62 : 0.9, rotate: -2 }} style={{ transformOrigin: 'top center' }} className="-mb-24 origin-top">
                    <ChitPaper lit={lit} scanning={scanning} done={rows.length} />
                  </motion.div>
                </motion.div>

                <div className="relative z-10 mt-2 rounded-3xl bg-ld-card p-4 ld-board-sm">
                  <div className="flex items-baseline justify-between">
                    <p className="font-display text-[17px] font-bold">ಬಿಲ್ · {SAMPLE_CHIT.customer}</p>
                    <p className="text-[11px] text-ld-inkfaint">from the chit, no typing</p>
                  </div>
                  <div className="mt-2 flex flex-col">
                    <AnimatePresence>
                      {rows.map((r) => (
                        <motion.div
                          key={r.itemId}
                          initial={{ opacity: 0, y: -30, scale: 0.9 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          transition={{ type: 'spring', stiffness: 380, damping: 26 }}
                          className="flex items-center gap-3 border-b border-dashed border-ld-line py-2 last:border-0"
                        >
                          <ItemArt art={r.item.art} size={34} />
                          <div className="min-w-0 flex-1 leading-tight">
                            <p className="font-display text-[16px] font-bold">
                              {r.item.kn} <span className="font-kn text-[13px] font-semibold text-ld-inksoft">× {formatQty(r.item, r.qty)}</span>
                            </p>
                            <StockTick item={r.item} from={r.before} to={r.after} go />
                          </div>
                          <p className="font-display text-[17px] font-bold">₹{r.amount}</p>
                        </motion.div>
                      ))}
                    </AnimatePresence>
                  </div>
                  <div className="mt-2 flex items-baseline justify-between border-t-2 border-ld-ink pt-2">
                    <p className="font-display text-[18px] font-bold">ಒಟ್ಟು · Total</p>
                    <p className="font-display text-[28px] font-extrabold">₹{Math.round(shownTotal)}</p>
                  </div>
                </div>

                {stage === 'review' && (
                  <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="mt-4 grid grid-cols-[1fr_auto] gap-3">
                    <button onClick={confirm} className="flex items-center justify-center gap-2 rounded-2xl bg-ld-leaf py-4 font-display text-[22px] font-extrabold text-white ld-board ld-press">
                      <Check className="h-7 w-7" strokeWidth={3} /> ಸರಿ
                    </button>
                    <button onClick={onClose} className="rounded-2xl border-2 border-ld-ink bg-ld-card px-5 font-display text-[17px] font-bold">
                      ಬದಲಿಸಿ
                    </button>
                  </motion.div>
                )}
              </motion.div>
            ) : (
              <motion.div key="qr" initial={{ rotateX: -90, opacity: 0 }} animate={{ rotateX: 0, opacity: 1 }} transition={{ duration: 0.45 }} style={{ transformOrigin: 'top' }} className="mt-4 flex flex-col items-center">
                <div className="w-full rounded-3xl bg-ld-card p-5 text-center ld-board">
                  {!khata ? (
                    <>
                      <p className="font-display text-[20px] font-bold">ಗ್ರಾಹಕರು ಸ್ಕ್ಯಾನ್ ಮಾಡಲಿ</p>
                      <p className="text-[12px] text-ld-inkfaint">Customer scans: gets the bill and pays by UPI</p>
                      {qr && <img src={qr} alt="UPI QR code for this bill" className="mx-auto mt-3 w-[220px] rounded-xl" />}
                      <p className="mt-2 font-display text-[34px] font-extrabold">₹{total}</p>
                      <p className="text-[11px] text-ld-inkfaint">demo UPI ID</p>
                    </>
                  ) : (
                    <div className="py-6">
                      <BookOpen className="mx-auto h-12 w-12 text-ld-kumkum" />
                      <p className="mt-2 font-display text-[22px] font-bold">{SAMPLE_CHIT.customer} ಖಾತೆಗೆ ₹{total} ಬರೆದಿದೆ</p>
                      <p className="text-[12px] text-ld-inkfaint">Added to {SAMPLE_CHIT.customer}&apos;s khata</p>
                    </div>
                  )}
                </div>
                <div className="mt-3 rounded-2xl bg-ld-leafsoft px-4 py-2 text-center text-[13px] font-semibold text-ld-leaf">
                  ಸ್ಟಾಕ್ ತಾನಾಗೇ ಬದಲಾಯಿತು · Stock updated by itself, customers see it now
                </div>
                {!khata && (
                  <button onClick={() => setKhata(true)} className="mt-4 text-[15px] font-semibold underline underline-offset-4">
                    {SAMPLE_CHIT.customer} ಖಾತೆಗೆ ಬರೆಯಿರಿ · Put on khata instead
                  </button>
                )}
                <button onClick={onClose} className="mt-4 w-full rounded-2xl bg-ld-turmeric py-3.5 font-display text-[20px] font-extrabold ld-board-sm ld-press">
                  ಮುಗಿಯಿತು · Done
                </button>
              </motion.div>
            )}
          </>
        </div>
      )}
    </motion.div>
  );
}

// The paper chit with handwriting. Lines light up where they are written.
function ChitPaper({ lit, scanning, done = 0 }) {
  return (
    <div className="ld-chit relative h-[300px] w-[250px] px-6 pt-5 shadow-[6px_8px_0_rgba(31,42,92,.25)]">
      <p className="font-hand text-[24px] font-bold text-[#23348F] underline decoration-[#23348F]/50">{SAMPLE_CHIT.customer}</p>
      {SAMPLE_CHIT.lines.map((ln, i) => (
        <div key={i} className="absolute left-5 right-5" style={{ top: `${ln.y + 6}%` }}>
          {i === lit && <motion.div layoutId="hl" className="absolute -inset-x-1.5 -inset-y-0.5 rounded bg-ld-turmeric/45" initial={{ scaleX: 0 }} animate={{ scaleX: 1 }} style={{ originX: 0 }} />}
          <p className={`relative font-hand text-[21px] leading-none text-[#23348F] ${i < done && i !== lit ? 'line-through decoration-ld-leaf/70 decoration-2' : ''}`}>{ln.text}</p>
        </div>
      ))}
      {scanning && (
        <motion.div className="ld-scanline" initial={{ top: '-15%' }} animate={{ top: '100%' }} transition={{ duration: 1.25, ease: 'easeInOut' }} />
      )}
    </div>
  );
}
