'use client';
// Shop details without a form: each detail comes from something the shop already has.
//   name (and phone, if painted)  <- a photo of the signboard
//   UPI ID                        <- a photo of the QR sticker on the counter (decoded on the phone, exact)
//   GSTIN and GST type            <- a photo of the GST certificate, only if the shop has GST
//   landmark                      <- two taps: a place every village has (or a mapped one nearby) + next to / opposite / near
// Typing stays possible as a fallback, behind a small "edit" link.
import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { Modal } from '@/components/ui/Modal';
import { Icon } from '@/components/ui/Icon';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n';
import { api, vibrate } from '@/lib/client';
import { pickImage } from '@/lib/media';
import { parseUpi, readQR } from '@/lib/qr';

// places every Karnataka village has; gen = the "of" form used before ಪಕ್ಕ / ಎದುರು / ಹತ್ತಿರ
const COMMON = [
  { k: 'bus', icon: 'Bus', kn: 'ಬಸ್ ನಿಲ್ದಾಣ', gen: 'ಬಸ್ ನಿಲ್ದಾಣದ', en: 'bus stop' },
  { k: 'temple', icon: 'Landmark', kn: 'ದೇವಸ್ಥಾನ', gen: 'ದೇವಸ್ಥಾನದ', en: 'temple' },
  { k: 'school', icon: 'School', kn: 'ಶಾಲೆ', gen: 'ಶಾಲೆಯ', en: 'school' },
  { k: 'panchayat', icon: 'Building2', kn: 'ಪಂಚಾಯತ್ ಕಚೇರಿ', gen: 'ಪಂಚಾಯತ್ ಕಚೇರಿಯ', en: 'panchayat office' },
  { k: 'dairy', icon: 'Milk', kn: 'ಹಾಲಿನ ಡೈರಿ', gen: 'ಹಾಲಿನ ಡೈರಿಯ', en: 'milk dairy' },
  { k: 'tank', icon: 'Droplets', kn: 'ನೀರಿನ ಟ್ಯಾಂಕ್', gen: 'ನೀರಿನ ಟ್ಯಾಂಕ್', en: 'water tank' },
  { k: 'tree', icon: 'Trees', kn: 'ಅರಳಿ ಕಟ್ಟೆ', gen: 'ಅರಳಿ ಕಟ್ಟೆಯ', en: 'peepal tree' },
  { k: 'circle', icon: 'CircleDot', kn: 'ಸರ್ಕಲ್', gen: 'ಸರ್ಕಲ್', en: 'circle' },
];
const REL = [{ k: 'next', kn: 'ಪಕ್ಕ', en: 'Next to' }, { k: 'opp', kn: 'ಎದುರು', en: 'Opposite' }, { k: 'near', kn: 'ಹತ್ತಿರ', en: 'Near' }];
const KIND_ICON = { temple: 'Landmark', school: 'School', bus_stop: 'Bus', bank: 'Landmark', hospital: 'Cross', clinic: 'Cross', police: 'Shield', fuel: 'Fuel', post_office: 'Mail' };

const pick0 = (shop) => ({
  name: shop.name || '', name_kn: shop.name_kn || '', phone: shop.phone || '', upi_id: shop.upi_id || '',
  gst_mode: shop.gst_mode || 'none', gstin: shop.gstin || '', landmark: shop.landmark || '', landmark_kn: shop.landmark_kn || '',
  show_prices: !!shop.show_prices,
});

export function Settings({ open, onClose, shop, onSaved, shops, onSwitch }) {
  const { t, pick } = useT();
  const toast = useToast();
  const [f, setF] = useState({});
  const [read, setRead] = useState({});        // which details were just read from a photo
  const [reading, setReading] = useState(null); // 'board' | 'upi' | 'gst' while a photo is being read
  const [edit, setEdit] = useState(null);       // fallback typing for one detail
  const [near, setNear] = useState([]);         // mapped places close to the shop
  const [place, setPlace] = useState(null);     // landmark picked, waiting for next to / opposite / near
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!open || !shop) return;
    setF(pick0(shop)); setRead({}); setEdit(shop.phone ? null : 'phone'); setPlace(null);
    api(`shop/${shop.id}/landmarks`).then(setNear).catch(() => setNear([]));
  }, [open, shop]);
  const dirty = useMemo(() => shop && JSON.stringify(f) !== JSON.stringify(pick0(shop)), [f, shop]);
  if (!shop) return null;

  async function photo(kind) {
    let img;
    try { img = await pickImage({ capture: true }); } catch { return; }
    setReading(kind);
    try {
      if (kind === 'upi') {
        const u = parseUpi(await readQR(img));
        if (!u) { toast({ title: t('sd_qr_none'), body: t('sd_qr_none_s') }); return; }
        setF((s) => ({ ...s, upi_id: u.upi }));
        setRead((r) => ({ ...r, upi: true }));
      } else if (kind === 'board') {
        const out = await api('ai/shopdoc', { method: 'POST', body: { kind: 'signboard', image: img, shop_id: shop.id } });
        if (!out.name_kn && !out.name_en) { toast({ title: t('sd_board_none'), body: t('sd_again') }); return; }
        setF((s) => ({ ...s, name_kn: out.name_kn || s.name_kn, name: out.name_en || s.name, phone: out.phone || s.phone }));
        setRead((r) => ({ ...r, board: true, phone: r.phone || !!out.phone }));
      } else {
        const out = await api('ai/shopdoc', { method: 'POST', body: { kind: 'gst', image: img, shop_id: shop.id } });
        if (!out.gstin) { toast({ title: t('sd_gst_none'), body: t('sd_again') }); return; }
        setF((s) => ({ ...s, gstin: out.gstin, gst_mode: out.type || (s.gst_mode === 'none' ? 'regular' : s.gst_mode) }));
        setRead((r) => ({ ...r, gst: true }));
      }
      vibrate(15);
    } catch (e) { toast({ title: t('error'), body: e.message, tone: 'bad' }); }
    finally { setReading(null); }
  }

  function setLandmark(rel) {
    const v = shop.village_kn || '', ve = shop.village || '';
    const p = place;
    const kn = p.common ? `${v ? `${v} ` : ''}${p.gen} ${rel.kn}` : `${p.name_kn || p.name} ${rel.kn}`;
    const en = p.common ? `${rel.en} ${ve ? `${ve} ` : 'the '}${p.en}` : `${rel.en} ${p.name}`;
    setF((s) => ({ ...s, landmark_kn: kn, landmark: en }));
    setPlace(null); vibrate(10);
  }

  async function save() {
    setBusy(true);
    try {
      const body = { ...f, gstin: f.gst_mode === 'none' ? null : (f.gstin || null), upi_id: f.upi_id || null, phone: f.phone || null };
      const s = await api(`shop/${shop.id}`, { method: 'PATCH', body });
      onSaved({ ...shop, ...s }); onClose();
    } catch (e) { toast({ title: t('error'), body: e.message, tone: 'bad' }); } finally { setBusy(false); }
  }

  const fixInput = 'h-12 w-full rounded-2xl bg-d-1 px-4 text-[15px] text-fg outline-none ring-1 ring-black/[.1] placeholder:text-fg-3';

  return (
    <Modal open={open} onClose={onClose} title={t('shop_details')}>
      <p className="-mt-1 text-[14px] leading-snug text-fg-2">{t('sd_intro')}</p>

      {/* signboard -> name (+ phone) */}
      <Detail icon="Store" title={t('sd_board')} read={read.board}
        value={<><div className="text-[17px] font-bold leading-snug">{f.name_kn || '—'}</div><div className="text-[13.5px] text-fg-2">{f.name}</div></>}
        action={<PhotoBtn busy={reading === 'board'} onClick={() => photo('board')} label={t('sd_board_btn')} />}
        onEdit={() => setEdit(edit === 'name' ? null : 'name')} editing={edit === 'name'}>
        <input value={f.name_kn} onChange={(e) => setF((s) => ({ ...s, name_kn: e.target.value }))} placeholder="ಅಂಗಡಿ ಹೆಸರು" className={fixInput} />
        <input value={f.name} onChange={(e) => setF((s) => ({ ...s, name: e.target.value }))} placeholder="Shop name" className={`mt-2 ${fixInput}`} />
      </Detail>

      {/* QR sticker -> UPI ID */}
      <Detail icon="QrCode" title={t('sd_upi')} read={read.upi} sub={t('sd_upi_s')}
        value={f.upi_id ? <div className="num text-[16px] font-bold">{f.upi_id}</div> : <div className="text-[15px] text-fg-3">{t('sd_not_yet')}</div>}
        action={<PhotoBtn busy={reading === 'upi'} onClick={() => photo('upi')} label={t('sd_upi_btn')} />}
        onEdit={() => setEdit(edit === 'upi' ? null : 'upi')} editing={edit === 'upi'}>
        <input value={f.upi_id} onChange={(e) => setF((s) => ({ ...s, upi_id: e.target.value.trim() }))} placeholder="name@bank" className={fixInput} />
      </Detail>

      {/* phone: from the board when it is painted there, else typed once */}
      <Detail icon="Phone" title={t('sd_phone')} read={read.phone}
        value={f.phone ? <div className="num text-[16px] font-bold">{f.phone.replace(/(\d{5})(\d{5})/, '$1 $2')}</div> : <div className="text-[15px] text-fg-3">{t('sd_phone_none')}</div>}
        onEdit={() => setEdit(edit === 'phone' ? null : 'phone')} editing={edit === 'phone'} noLink={!f.phone}>
        <input value={f.phone} onChange={(e) => setF((s) => ({ ...s, phone: e.target.value.replace(/\D/g, '').slice(0, 10) }))} inputMode="tel" placeholder={t('kh_phone_ph')} className={`num ${fixInput}`} />
      </Detail>

      {/* landmark: two taps */}
      <div className="mt-3 rounded-[22px] bg-d-2 p-4">
        <div className="flex items-start gap-3">
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-d-1"><Icon name="MapPin" size={19} /></span>
          <div className="min-w-0 flex-1">
            <div className="text-[13px] font-semibold text-fg-2">{t('sd_landmark')}</div>
            <div className="mt-0.5 text-[16px] font-bold leading-snug">{pick(f.landmark, f.landmark_kn) || '—'}</div>
          </div>
        </div>
        {place ? (
          <motion.div initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} className="mt-3">
            <div className="text-[13px] text-fg-2">{t('sd_where', { place: pick(place.common ? place.en[0].toUpperCase() + place.en.slice(1) : place.name, place.common ? place.kn : place.name_kn || place.name) })}</div>
            <div className="mt-2 grid grid-cols-3 gap-2">
              {REL.map((r) => (
                <button key={r.k} onClick={() => setLandmark(r)} className="h-12 rounded-2xl bg-pr text-[15px] font-bold text-white active:opacity-90">{pick(r.en, r.kn)}</button>
              ))}
            </div>
            <button onClick={() => setPlace(null)} className="mt-2 h-9 px-1 text-[13px] text-fg-3">{t('cancel')}</button>
          </motion.div>
        ) : (
          <>
            <div className="mt-3 text-[12.5px] text-fg-3">{t('sd_landmark_s')}</div>
            <div className="mt-2 flex flex-wrap gap-2">
              {near.slice(0, 4).map((p) => (
                <button key={p.name} onClick={() => setPlace(p)} className="flex h-10 items-center gap-1.5 rounded-full bg-d-1 px-3 text-[13.5px] font-semibold ring-1 ring-black/[.1] active:bg-d-3">
                  <Icon name={KIND_ICON[p.kind] || 'MapPin'} size={15} />{pick(p.name, p.name_kn || p.name)}<span className="num text-[11.5px] font-normal text-fg-3">{p.m} m</span>
                </button>
              ))}
              {COMMON.map((p) => (
                <button key={p.k} onClick={() => setPlace({ ...p, common: true })} className="flex h-10 items-center gap-1.5 rounded-full bg-d-1 px-3 text-[13.5px] font-semibold ring-1 ring-black/[.1] active:bg-d-3">
                  <Icon name={p.icon} size={15} />{pick(p.en[0].toUpperCase() + p.en.slice(1), p.kn)}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      {/* GST: only if the shop has it */}
      <Detail icon="ReceiptText" title="GST" read={read.gst}
        value={f.gst_mode === 'none' ? <div className="text-[15px] font-semibold">{t('gst_none')}</div>
          : <><div className="text-[16px] font-bold">{t(`gst_${f.gst_mode}`)}</div><div className="num text-[13.5px] tracking-wide text-fg-2">{f.gstin || '—'}</div></>}
        action={<PhotoBtn busy={reading === 'gst'} onClick={() => photo('gst')} label={t('sd_gst_btn')} />}
        onEdit={() => setEdit(edit === 'gst' ? null : 'gst')} editing={edit === 'gst'}>
        <div className="grid grid-cols-3 gap-2">
          {['none', 'composition', 'regular'].map((m) => (
            <button key={m} onClick={() => setF((s) => ({ ...s, gst_mode: m }))} className={`h-11 rounded-2xl px-1 text-[12.5px] font-semibold ${f.gst_mode === m ? 'bg-pr text-white' : 'bg-d-1 ring-1 ring-black/[.1]'}`}>{t(`gst_${m}`)}</button>
          ))}
        </div>
        {f.gst_mode !== 'none' && <input value={f.gstin} onChange={(e) => setF((s) => ({ ...s, gstin: e.target.value.toUpperCase() }))} maxLength={15} placeholder="29ABCDE1234F1Z5" className={`mt-2 uppercase tracking-wider ${fixInput}`} />}
      </Detail>

      {/* what customers see */}
      <div className="mt-3 rounded-[22px] bg-d-2 p-4">
        <Toggle on={f.show_prices} onClick={() => setF((s) => ({ ...s, show_prices: !s.show_prices }))} title={t('st_prices')} sub={t(f.show_prices ? 'st_prices_on' : 'st_prices_off')} />
      </div>

      <PhoneCode shop={shop} />

      <div className="sticky bottom-0 -mx-5 mt-4 bg-d-1 px-5 pb-1 pt-2">
        <button onClick={save} disabled={busy || !dirty} className="dbtn-white h-14 w-full text-[16px]">
          {busy ? <Icon name="Loader2" size={19} className="animate-spin" /> : <Icon name="Check" size={19} strokeWidth={2.6} />}{t('save')}
        </button>
      </div>

      {shops?.length > 1 && (
        <>
          <div className="mt-6 kick">{t('switch_shop')}</div>
          <div className="mt-2 flex flex-col gap-1">
            {shops.map((s) => (
              <button key={s.id} onClick={() => { onSwitch(s.slug); onClose(); }} className={`flex items-center justify-between rounded-2xl px-3 py-2.5 text-left text-[14px] ${s.id === shop.id ? 'bg-d-2 font-semibold' : 'text-fg-2'}`}>
                <span className="truncate">{pick(s.name, s.name_kn)}</span><span className="text-[12px] text-fg-3">{s.village}</span>
              </button>
            ))}
          </div>
        </>
      )}
    </Modal>
  );
}

/** One detail: what is saved now, the photo button that fills it, and a small "edit" link for typing it instead. */
function Detail({ icon, title, sub, value, read, action, onEdit, editing, noLink, children }) {
  const { t } = useT();
  return (
    <div className="mt-3 rounded-[22px] bg-d-2 p-4">
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-d-1"><Icon name={icon} size={19} /></span>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2 text-[13px] font-semibold text-fg-2">
            {title}
            {read && <span className="flex items-center gap-1 rounded-full bg-fg px-2 py-0.5 text-[11px] font-semibold text-d-bg"><Icon name="Check" size={11} strokeWidth={3} />{t('sd_read')}</span>}
          </div>
          <div className="mt-0.5">{value}</div>
          {sub && <div className="mt-1 text-[12px] leading-snug text-fg-3">{sub}</div>}
        </div>
      </div>
      {(action || !noLink) && (
        <div className="mt-3 flex items-center gap-2">
          {action}
          {!noLink && <button onClick={onEdit} className="h-11 px-2 text-[13px] font-semibold text-fg-2 underline decoration-black/20 underline-offset-4">{editing ? t('close') : t('sd_type')}</button>}
        </div>
      )}
      {editing && <div className="mt-3">{children}</div>}
    </div>
  );
}

function PhotoBtn({ busy, onClick, label }) {
  const { t } = useT();
  return (
    <button onClick={onClick} disabled={busy} className="flex h-11 flex-1 items-center justify-center gap-2 rounded-full bg-pr px-4 text-[14.5px] font-bold text-white active:opacity-90 disabled:opacity-70">
      {busy ? <><Icon name="Loader2" size={17} className="animate-spin" />{t('sd_reading')}</> : <><Icon name="Camera" size={17} />{label}</>}
    </button>
  );
}

function Toggle({ on, onClick, title, sub }) {
  return (
    <button onClick={onClick} role="switch" aria-checked={on} className="flex w-full items-center gap-3 text-left">
      <div className="min-w-0 flex-1"><div className="text-[15px] font-semibold">{title}</div><div className="mt-0.5 text-[12.5px] text-fg-3">{sub}</div></div>
      <span className={`relative h-7 w-12 shrink-0 rounded-full transition ${on ? 'bg-pr' : 'bg-d-4'}`}><span className={`absolute top-1 h-5 w-5 rounded-full transition-all ${on ? 'left-6 bg-d-bg' : 'left-1 bg-fg-2'}`} /></span>
    </button>
  );
}

/** Run the shop on a second phone (a son, a helper): show a 4-digit code to type there. */
function PhoneCode({ shop }) {
  const { t } = useT();
  const [code, setCode] = useState(null);
  const [busy, setBusy] = useState(false);
  const make = async () => {
    setBusy(true);
    try { setCode((await api(`shop/${shop.id}/code`, { method: 'POST' })).code); } catch {} finally { setBusy(false); }
  };
  return (
    <div className="mt-3 rounded-[22px] bg-d-2 p-4">
      <div className="flex items-center gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-d-1"><Icon name="Smartphone" size={19} /></span>
        <div className="min-w-0 flex-1">
          <div className="text-[15px] font-semibold">{t('sd_phone2')}</div>
          <div className="text-[12.5px] text-fg-3">{t(code ? 'sd_code_s' : 'sd_phone2_s')}</div>
        </div>
      </div>
      {code ? (
        <div className="mt-3 flex items-center justify-between rounded-2xl bg-d-1 px-4 py-3">
          <span className="num text-[34px] font-bold tracking-[.3em]">{code}</span>
          <button onClick={make} disabled={busy} className="dbtn-dark h-10 px-3.5 text-[13px]"><Icon name="RefreshCw" size={15} />{t('sd_new_code')}</button>
        </div>
      ) : (
        <button onClick={make} disabled={busy} className="dbtn-white mt-3 h-12 w-full text-[15px]">
          {busy ? <Icon name="Loader2" size={18} className="animate-spin" /> : <Icon name="KeyRound" size={18} />}{t('sd_show_code')}
        </button>
      )}
    </div>
  );
}
