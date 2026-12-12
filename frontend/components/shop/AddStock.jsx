'use client';
// Add stock by photo + one voice note. Camera -> AI names the product(s) and reads the pack -> hold to speak
// "six of these, I sell at fifty" -> save. No forms: every box can still be tapped to fix by hand.
import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Icon } from '@/components/ui/Icon';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n';
import { api, vibrate } from '@/lib/client';
import { pickImage, record } from '@/lib/media';
import { UNIT_KN } from '@/lib/units';
import { cropPhoto, grabFrame, readSession, startSitting, tickSession, duration, nf, qtyText } from '@/lib/inventory';

const FIELDS = [
  ['price', 'iv_sell', '₹'],
  ['cost_price', 'iv_cost', '₹'],
  ['mrp', 'iv_mrp', '₹'],
];

export function AddStock({ open, shop, onClose, onSaved }) {
  const { t, pick, lang } = useT();
  const toast = useToast();
  const [phase, setPhase] = useState('camera'); // camera | seeing | review | saved
  const [mode, setMode] = useState('item');
  const [photo, setPhoto] = useState(null);
  const [ratio, setRatio] = useState(0.75);
  const [items, setItems] = useState([]);
  const [flash, setFlash] = useState({});
  const [heard, setHeard] = useState('');
  const [rec, setRec] = useState(null); // {bars}
  const [busy, setBusy] = useState(false);
  const [needQty, setNeedQty] = useState(false);
  const [saved, setSaved] = useState(null);
  const [camErr, setCamErr] = useState(false);
  const [session, setSession] = useState(null);
  const [slow, setSlow] = useState(false);
  const [seeErr, setSeeErr] = useState(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const recRef = useRef(null);

  // reset on open, start the sitting clock
  useEffect(() => {
    if (!open) return;
    setPhase('camera'); setItems([]); setPhoto(null); setHeard(''); setSaved(null); setNeedQty(false);
    setSession(startSitting(shop.id));
  }, [open, shop.id]);

  // live camera while on the camera phase
  useEffect(() => {
    if (!open || phase !== 'camera') return;
    let alive = true;
    setCamErr(false);
    navigator.mediaDevices?.getUserMedia({ video: { facingMode: { ideal: 'environment' }, width: { ideal: 1600 }, height: { ideal: 1200 } }, audio: false })
      .then((s) => {
        if (!alive) return s.getTracks().forEach((x) => x.stop());
        streamRef.current = s;
        if (videoRef.current) { videoRef.current.srcObject = s; videoRef.current.play().catch(() => {}); }
      })
      .catch(() => setCamErr(true));
    if (!navigator.mediaDevices) setCamErr(true);
    return () => { alive = false; streamRef.current?.getTracks().forEach((x) => x.stop()); streamRef.current = null; };
  }, [open, phase]);

  async function shoot() {
    const v = videoRef.current;
    if (!v || !v.videoWidth) return;
    vibrate(20);
    see(grabFrame(v));
  }
  async function fromGallery(capture) {
    try { see(await pickImage({ capture })); } catch {}
  }

  async function see(img) {
    setPhoto(img); setPhase('seeing'); setHeard(''); setNeedQty(false); setSlow(false); setSeeErr(null);
    const slowTimer = setTimeout(() => setSlow(true), 8000);
    const im = new Image(); im.onload = () => setRatio(im.height / im.width); im.src = img;
    try {
      const r = await api('ai/identify', { method: 'POST', body: { shop_id: shop.id, image: img, mode } });
      if (!r.items.length) { toast({ title: t('iv_nothing'), tone: 'bad' }); setPhase('camera'); return; }
      const withThumbs = await Promise.all(r.items.map(async (d) => ({ ...d, thumb: await cropPhoto(img, mode === 'item' && !d.box ? null : d.box).catch(() => null) })));
      setItems(withThumbs);
      setFlash(Object.fromEntries(withThumbs.flatMap((d) => [d.mrp_from_pack && `${d.key}.mrp`, d.expiry_from_pack && `${d.key}.expiry`, d.qty && `${d.key}.qty`].filter(Boolean).map((k) => [k, Date.now()]))));
      setPhase('review');
      vibrate([10, 40, 10]);
    } catch (e) {
      setSeeErr(e.message || t('error')); // keep the photo: one tap to try again
    } finally { clearTimeout(slowTimer); }
  }

  const setField = (key, f, v) => setItems((xs) => xs.map((x) => (x.key === key ? { ...x, [f]: v } : x)));

  // ---- hold to speak
  async function holdStart(e) {
    e.preventDefault();
    if (recRef.current || busy) return;
    try {
      const r = await record();
      recRef.current = { r, at: Date.now() };
      vibrate(15);
      const bars = Array(24).fill(0.08);
      setRec({ bars });
      const tick = () => {
        if (!recRef.current) return;
        bars.push(Math.max(0.08, r.level())); bars.shift();
        setRec({ bars: [...bars] });
        if (Date.now() - recRef.current.at > 25000) return holdEnd();
        requestAnimationFrame(tick);
      };
      tick();
    } catch { toast({ title: t('mic_denied'), tone: 'bad' }); }
  }
  async function holdEnd() {
    const cur = recRef.current;
    recRef.current = null;
    setRec(null);
    if (!cur) return;
    if (Date.now() - cur.at < 500) { cur.r.cancel(); toast({ title: t('iv_hold'), body: t('iv_hold_s') }); return; }
    const audio = await cur.r.stop();
    setBusy(true);
    try {
      const out = await api('ai/fill', { method: 'POST', body: { audio, items: items.map(({ key, name, name_kn, unit, qty, price, cost_price, mrp, expiry }) => ({ key, name, name_kn, unit, qty, price, cost_price, mrp, expiry })) } });
      setHeard(out.transcript);
      const now = Date.now();
      const fl = {};
      setItems((xs) => xs.map((x) => {
        const u = out.updates.find((y) => y.key === x.key);
        if (!u) return x;
        const n = { ...x };
        for (const [k, v] of Object.entries(u)) if (k !== 'key') { n[k] = v; fl[`${x.key}.${k}`] = now; }
        return n;
      }));
      setFlash((f) => ({ ...f, ...fl }));
      if (!out.updates.length) toast({ title: t('iv_heard'), body: out.transcript || '…' });
      else {
        // ask back for any count still missing, by name, so he just says the number next
        const left = items.filter((x) => !(Number(out.updates.find((y) => y.key === x.key)?.qty ?? x.qty) > 0));
        if (left.length) { setNeedQty(true); toast({ title: t('iv_need_qty'), body: left.map((x) => pick(x.name, x.name_kn)).join(', ') }); }
      }
      vibrate(12);
    } catch (e) { toast({ title: t('error'), body: e.message, tone: 'bad' }); }
    setBusy(false);
  }

  async function save() {
    if (!items.length || busy) return;
    if (items.some((x) => !(Number(x.qty) > 0))) { setNeedQty(true); vibrate([30, 60, 30]); toast({ title: t('iv_need_qty'), tone: 'bad' }); return; }
    setBusy(true);
    try {
      const lines = items.map((x) => ({
        item_id: x.item_id || undefined,
        new_item: x.item_id ? undefined : { name: x.name, name_kn: x.name_kn, category: x.category, unit: x.unit, brand: x.brand, size: x.size, aliases: x.aliases },
        qty: Number(x.qty), unit: x.unit, mode: 'add',
        price: x.price ?? undefined, cost_price: x.cost_price ?? undefined, mrp: x.mrp ?? undefined,
        expiry: x.expiry || undefined, low_level: x.low_level ?? undefined, photo: x.thumb || undefined,
      }));
      const r = await api('stock/add', { method: 'POST', body: { shop_id: shop.id, source: 'photo', lines } });
      setSession(tickSession(shop.id, r.lines.length));
      setSaved(r.lines.map((l) => ({ ...l, thumb: items.find((x) => x.item_id === l.item_id || x.name === l.name)?.thumb })));
      setPhase('saved');
      vibrate([10, 30, 10, 30, 40]);
      onSaved?.();
    } catch (e) { toast({ title: t('error'), body: e.message, tone: 'bad' }); }
    setBusy(false);
  }

  const sitting = session?.sitting;
  const sittingText = sitting && sitting.items ? t('iv_session', { n: sitting.items, m: Math.max(1, Math.round((sitting.last - sitting.start) / 60000)) }) : null;

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[60] mx-auto flex max-w-md flex-col bg-d-bg text-fg" initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }} transition={{ type: 'spring', damping: 30, stiffness: 280 }}>
          {/* top bar */}
          <div className="relative z-20 flex items-center gap-2 px-3 pb-2 pt-[max(12px,env(safe-area-inset-top))]">
            <button onClick={onClose} aria-label="close" className="grid h-11 w-11 place-items-center rounded-full bg-d-2 press"><Icon name="X" size={21} /></button>
            <div className="flex-1 text-center">
              <div className="text-[15px] font-semibold">{t('iv_add')}</div>
              {sittingText && <div className="num text-[12px] text-fg-3">{sittingText}</div>}
            </div>
            {phase === 'review'
              ? <button onClick={() => setPhase('camera')} className="h-11 rounded-full bg-d-2 px-3.5 text-[13px] font-semibold press">{t('iv_retake')}</button>
              : <span className="w-11" />}
          </div>

          {(phase === 'camera' || phase === 'seeing') && (
            <div className="relative mx-3 flex-1 overflow-hidden rounded-[26px] bg-black">
              {phase === 'camera' && !camErr && <video ref={videoRef} playsInline muted className="absolute inset-0 h-full w-full object-cover" />}
              {phase === 'seeing' && photo && <img src={photo} alt="" className="absolute inset-0 h-full w-full object-cover" />}
              {/* guide frame */}
              <div className={`absolute left-1/2 top-[46%] -translate-x-1/2 -translate-y-1/2 ${mode === 'item' ? 'h-[62vw] max-h-[280px] w-[62vw] max-w-[280px]' : 'h-[44vw] max-h-[200px] w-[80vw] max-w-[380px]'} transition-all duration-300`}>
                {['left-0 top-0 border-l-[3px] border-t-[3px] rounded-tl-2xl', 'right-0 top-0 border-r-[3px] border-t-[3px] rounded-tr-2xl', 'left-0 bottom-0 border-l-[3px] border-b-[3px] rounded-bl-2xl', 'right-0 bottom-0 border-r-[3px] border-b-[3px] rounded-br-2xl']
                  .map((c) => <span key={c} className={`absolute h-8 w-8 border-white ${c}`} />)}
                {phase === 'seeing' && !seeErr && <div className="absolute inset-x-2 top-0 h-[10%] overflow-visible"><div className="scanline h-[2px] rounded-full bg-white" /></div>}
              </div>
              {phase === 'camera' && camErr && (
                <div className="absolute inset-0 grid place-items-center p-8 text-center">
                  <div>
                    <Icon name="CameraOff" size={36} className="mx-auto text-fg-3" />
                    <div className="mt-3 text-[15px] font-semibold">{t('iv_cam_off')}</div>
                    <button onClick={() => fromGallery(true)} className="dbtn-white mt-5 h-14 px-6 text-[16px]">{t('iv_take')}</button>
                  </div>
                </div>
              )}
              {phase === 'camera' && !camErr && <div className="absolute inset-x-0 top-4 text-center"><span className="rounded-full bg-black/55 px-3.5 py-1.5 text-[13.5px] font-medium backdrop-blur">{t(mode === 'item' ? 'iv_point' : 'iv_point_row')}</span></div>}
              {phase === 'seeing' && (
                <motion.div initial={{ y: 20, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="absolute inset-x-3 bottom-3 rounded-[20px] bg-d-1/95 p-4 ring-1 ring-black/[.08] backdrop-blur-xl">
                  {seeErr ? (
                    <div>
                      <div className="text-[16px] font-semibold">{t('iv_failed')}</div>
                      <div className="mt-0.5 text-[13px] text-fg-3">{t('iv_failed_s')}</div>
                      <div className="mt-3 flex gap-2">
                        <button onClick={() => see(photo)} className="dbtn-white h-12 flex-1 text-[15px]"><Icon name="RotateCw" size={18} />{t('iv_try_again')}</button>
                        <button onClick={() => { setSeeErr(null); setPhase('camera'); }} className="dbtn-dark h-12 px-4 text-[15px]">{t('iv_retake')}</button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3">
                      <span className="h-5 w-5 animate-spin rounded-full border-2 border-fg border-t-transparent" />
                      <div><div className="text-[15.5px] font-semibold">{t('iv_seeing')}</div><div className="text-[13px] text-fg-3">{t(slow ? 'iv_slow' : 'iv_seeing_s')}</div></div>
                    </div>
                  )}
                </motion.div>
              )}
            </div>
          )}

          {phase === 'camera' && (
            <div className="relative z-20 px-5 pb-[max(20px,env(safe-area-inset-bottom))] pt-4">
              <div className="mx-auto mb-5 flex w-fit rounded-full bg-d-2 p-1">
                {['item', 'shelf'].map((m) => (
                  <button key={m} onClick={() => setMode(m)} className={`h-9 rounded-full px-4 text-[13.5px] font-semibold transition ${mode === m ? 'bg-pr text-white' : 'text-fg-2'}`}>{t(m === 'item' ? 'iv_one' : 'iv_row')}</button>
                ))}
              </div>
              <div className="flex items-center justify-between">
                <button onClick={() => fromGallery(false)} className="flex w-16 flex-col items-center gap-1 text-[11.5px] font-medium text-fg-2 press"><span className="grid h-12 w-12 place-items-center rounded-2xl bg-d-2"><Icon name="Images" size={21} /></span>{t('iv_gallery')}</button>
                <button onClick={camErr ? () => fromGallery(true) : shoot} aria-label={t('iv_take')} className="grid h-[78px] w-[78px] place-items-center rounded-full border-[3px] border-fg press"><span className="h-[64px] w-[64px] rounded-full bg-pr" /></button>
                <span className="w-16" />
              </div>
            </div>
          )}

          {phase === 'review' && (
            <div className="flex min-h-0 flex-1 flex-col">
              <div className="min-h-0 flex-1 overflow-y-auto pb-4">
                {/* the photo with what the AI saw */}
                <div className="px-3 pb-1">
                  <div className="relative mx-auto overflow-hidden rounded-[20px]" style={{ aspectRatio: `1 / ${ratio}`, maxHeight: '34vh', maxWidth: `calc(34vh / ${ratio})` }}>
                    <img src={photo} alt="" className="absolute inset-0 h-full w-full object-cover" />
                    {items.map((x, i) => x.box && (
                      <div key={x.key} className="drawbox absolute rounded-lg border-2 border-white shadow-[0_0_0_1px_rgba(0,0,0,.35)]" style={{ animationDelay: `${i * 120}ms`, top: `${x.box[0] / 10}%`, left: `${x.box[1] / 10}%`, height: `${(x.box[2] - x.box[0]) / 10}%`, width: `${(x.box[3] - x.box[1]) / 10}%` }}>
                        <span className="absolute -left-[2px] -top-[2px] grid h-6 min-w-6 place-items-center rounded-br-lg rounded-tl-lg bg-white px-1.5 text-[12px] font-bold text-d-bg">{i + 1}</span>
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-3 px-3 pt-3">
                  {items.map((x, i) => (
                    <motion.div key={x.key} layout initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -60 }} transition={{ delay: i * 0.08 }} className="dcard p-3">
                      <div className="flex gap-3">
                        <div className="relative h-[64px] w-[64px] shrink-0 overflow-hidden rounded-2xl bg-d-2">
                          {x.thumb && <img src={x.thumb} alt="" className="h-full w-full object-cover" />}
                          {items.length > 1 && <span className="absolute left-0 top-0 grid h-5 min-w-5 place-items-center rounded-br-lg bg-white px-1 text-[11px] font-bold text-d-bg">{i + 1}</span>}
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="text-[17px] font-semibold leading-tight">{pick(x.name, x.name_kn)}</div>
                          <div className="mt-0.5 truncate text-[12.5px] text-fg-3">{lang === 'kn' ? x.name : x.name_kn}{x.brand && !x.name.includes(x.brand) ? ` · ${x.brand}` : ''}</div>
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {x.is_new ? <span className="rounded-full bg-fg px-2 py-0.5 text-[11px] font-semibold text-d-bg">{t('iv_new')}</span>
                              : x.in_stock != null && <span className="rounded-full bg-d-2 px-2 py-0.5 text-[11px] font-medium text-fg-2">{t('iv_have', { q: qtyText(x.in_stock, x.unit) })}</span>}
                          </div>
                        </div>
                        <button onClick={() => setItems((xs) => xs.filter((y) => y.key !== x.key))} aria-label={t('iv_remove')} className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-fg-3 hover:bg-d-2"><Icon name="X" size={18} /></button>
                      </div>

                      <div className="mt-3 grid grid-cols-3 gap-2">
                        <Field big label={t('iv_qty')} value={x.qty} unit={lang === 'kn' ? UNIT_KN[x.unit] || x.unit : x.unit} flashAt={flash[`${x.key}.qty`]} missing={needQty && !(Number(x.qty) > 0)} onChange={(v) => setField(x.key, 'qty', v)} />
                        {FIELDS.map(([f, label, pre]) => (
                          <Field key={f} label={t(label)} pre={pre} value={x[f]} flashAt={flash[`${x.key}.${f}`]} note={f === 'mrp' && x.mrp_from_pack ? t('iv_pack') : f === 'price' && x.mrp && Number(x.price) > Number(x.mrp) ? t('iv_over_mrp') : null} warn={f === 'price' && x.mrp && Number(x.price) > Number(x.mrp)} onChange={(v) => setField(x.key, f, v)} />
                        ))}
                        <Field date label={t('iv_expiry')} value={x.expiry} flashAt={flash[`${x.key}.expiry`]} note={x.expiry_from_pack ? t('iv_pack') : null} onChange={(v) => setField(x.key, 'expiry', v)} />
                      </div>
                    </motion.div>
                  ))}
                </div>
              </div>

              {/* speak + save */}
              <div className="border-t border-black/[.06] bg-d-bg px-3 pb-[max(14px,env(safe-area-inset-bottom))] pt-3">
                <div className="mb-2.5 min-h-[22px] px-1 text-[13.5px] leading-snug">
                  {rec ? <span className="font-semibold text-fg">{t('iv_release')}</span>
                    : busy ? <span className="flex items-center gap-2 text-fg-3"><span className="h-4 w-4 animate-spin rounded-full border-2 border-fg border-t-transparent" />{t('understanding')}</span>
                    : heard ? <span className="text-fg-2"><b className="font-semibold text-fg">{t('iv_heard')}:</b> “{heard}”</span>
                    : <span className="text-fg-3">{t('iv_hold_s')}</span>}
                </div>
                <div className="flex gap-2.5">
                  <button onPointerDown={holdStart} onPointerUp={holdEnd} onPointerLeave={() => recRef.current && holdEnd()} onPointerCancel={holdEnd} onContextMenu={(e) => e.preventDefault()}
                    className={`relative flex h-16 flex-1 touch-none select-none items-center justify-center gap-2.5 overflow-hidden rounded-2xl transition ${rec ? 'scale-[1.02] bg-pr text-white' : 'bg-d-2 text-fg ring-1 ring-black/[.08]'}`}>
                    {rec ? (
                      <span className="flex h-8 items-center gap-[3px]">{rec.bars.map((b, i) => <span key={i} className="w-[3px] rounded-full bg-d-bg" style={{ height: `${Math.round(b * 100)}%` }} />)}</span>
                    ) : (<><Icon name="Mic" size={22} /><span className="text-[15.5px] font-semibold">{t('iv_hold')}</span></>)}
                  </button>
                  <button onClick={save} disabled={busy || !items.length} className="dbtn-white h-16 px-6 text-[16px]">
                    {items.length > 1 ? t('iv_save_n', { n: items.length }) : t('iv_save')}
                  </button>
                </div>
              </div>
            </div>
          )}

          {phase === 'saved' && saved && (
            <div className="flex flex-1 flex-col px-5 pb-[max(20px,env(safe-area-inset-bottom))]">
              <div className="flex flex-1 flex-col justify-center">
                <motion.div initial={{ scale: 0.5, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', damping: 14 }} className="grid h-16 w-16 place-items-center rounded-full bg-fg text-d-bg"><Icon name="Check" size={32} strokeWidth={2.6} /></motion.div>
                <div className="mt-5 text-[28px] font-semibold leading-tight tracking-tight">{t('iv_saved', { n: saved.length })}</div>
                <div className="mt-2 flex items-center gap-2 text-[14.5px] text-fg-2"><span className="livedot h-2 w-2 rounded-full bg-fg" />{t('iv_saved_s')}</div>
                <div className="mt-6 space-y-2">
                  {saved.slice(0, 5).map((l, i) => (
                    <motion.div key={l.item_id} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + i * 0.07 }} className="dcard flex items-center gap-3 p-2.5">
                      <div className="h-11 w-11 overflow-hidden rounded-xl bg-d-2">{l.thumb && <img src={l.thumb} alt="" className="h-full w-full object-cover" />}</div>
                      <div className="min-w-0 flex-1 truncate text-[15px] font-medium">{pick(l.name, l.name_kn)}</div>
                      <div className="num text-[13.5px] text-fg-3">{nf(l.before)} → <b className="text-[17px] font-semibold text-fg">{qtyText(l.after, l.unit)}</b></div>
                    </motion.div>
                  ))}
                </div>
                {session && session.items > 0 && (
                  <div className="mt-5 rounded-2xl bg-d-1 px-4 py-3 text-[13.5px] text-fg-2 ring-1 ring-black/[.06]">{t('iv_total_metric', { n: session.items, h: duration(Math.max(session.ms, 60000), lang) })}</div>
                )}
              </div>
              <div className="flex gap-2.5">
                <button onClick={onClose} className="dbtn-dark h-14 flex-1 text-[16px]">{t('done')}</button>
                <button onClick={() => { setItems([]); setPhoto(null); setPhase('camera'); }} className="dbtn-white h-14 flex-[1.4] text-[16px]"><Icon name="Camera" size={20} />{t('iv_add')}</button>
              </div>
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** One tappable value box. Flashes when the AI fills it. */
function Field({ label, value, unit, pre, big, date, note, warn, flashAt, missing, onChange }) {
  const [edit, setEdit] = useState(false);
  const has = value !== null && value !== undefined && value !== '';
  const shown = date ? (has ? new Date(value + 'T00:00:00').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: '2-digit' }) : '') : has ? nf(value) : '';
  return (
    <motion.label key={flashAt || 0} initial={flashAt ? { backgroundColor: '#5A5A60' } : false} animate={{ backgroundColor: missing ? 'rgba(240,70,75,0.14)' : big ? '#26262A' : '#1C1C1F' }} transition={{ duration: 1.2 }}
      className={`relative flex min-h-[64px] cursor-text flex-col justify-between rounded-2xl px-2.5 py-2 ${big ? 'row-span-2' : ''} ${missing ? 'ring-1 ring-hot' : ''}`}
      onClick={() => setEdit(true)}>
      <span className={`text-[11.5px] font-medium ${missing || warn ? 'text-hot' : 'text-fg-3'}`}>{label}</span>
      {edit ? (
        <input autoFocus type={date ? 'date' : 'number'} inputMode={date ? undefined : 'decimal'} defaultValue={value ?? ''}
          onBlur={(e) => { setEdit(false); const v = e.target.value; onChange(v === '' ? null : date ? v : Number(v)); }}
          onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
          className={`num w-full bg-transparent font-semibold text-fg outline-none [color-scheme:dark] ${big ? 'text-[34px]' : 'text-[19px]'}`} />
      ) : (
        <span className={`num font-semibold leading-none ${big ? 'text-[38px]' : date ? 'text-[15px]' : 'text-[19px]'} ${has ? 'text-fg' : 'text-fg-3'}`}>
          {has ? <>{pre && <span className="mr-0.5 text-[0.7em] text-fg-3">{pre}</span>}{shown}</> : '—'}
          {big && unit && <span className="ml-1 text-[14px] font-medium text-fg-3">{unit}</span>}
        </span>
      )}
      {note && <span className={`absolute right-2 top-2 text-[10px] font-medium ${warn ? 'text-hot' : 'text-fg-2'}`}>{note}</span>}
    </motion.label>
  );
}
