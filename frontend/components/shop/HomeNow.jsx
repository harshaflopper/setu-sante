'use client';
// Shop home. Only what the shopkeeper does or acts on today:
//   1. make a bill (calculator), or a chit photo, or speak, or "stock came"
//   2. today's sales, one number
//   3. Things to bring: the list he already writes before going to the wholesaler, filled in by itself
//      (running out, finished, what people nearby asked for and he doesn't have)
//   4. a few yes/no questions (still have it? keep it for a customer?) and what to sell soon
import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Icon, ItemIcon } from '@/components/ui/Icon';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n';
import { api, rupee, vibrate } from '@/lib/client';
import { daysUntil, photoUrl, qtyText } from '@/lib/inventory';
import { CountUp, SPRING, setLiveRest } from '@/components/ui/kit';
import { VoiceCall } from './VoiceCall';

export function HomeNow({ shop, version, empty, onCalc, onBill, onAdd, onSpeak }) {
  const { t, pick, lang } = useT();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [resolved, setResolved] = useState({});
  const [call, setCall] = useState(false);

  useEffect(() => {
    api(`shop/${shop.id}/attention`).then(setData).catch((e) => toast({ title: t('error'), body: e.message, tone: 'bad' }));
  }, [shop.id, version]); // eslint-disable-line react-hooks/exhaustive-deps

  const nm = (c) => pick(c.name, c.name_kn);
  async function confirm(c, qty) {
    try {
      await api('stock/confirm', { method: 'POST', body: { shop_id: shop.id, item_id: c.item_id, qty } });
      vibrate(15);
      setResolved((r) => ({ ...r, [cardKey(c)]: qty === 0 ? 'out' : 'ok' }));
    } catch (e) { toast({ title: t('error'), body: e.message, tone: 'bad' }); }
  }
  async function keep(c, status) {
    try {
      await api(`reservations/${c.id}`, { method: 'PATCH', body: { status } });
      vibrate(15); setResolved((r) => ({ ...r, [cardKey(c)]: status }));
    } catch (e) { toast({ title: t('error'), body: e.message, tone: 'bad' }); }
  }

  const today = data?.today;
  const cards = data?.cards || [];
  useEffect(() => { if (data?.area) setLiveRest(t('bn_rest', { n: data.area.searches })); }, [data, lang]); // eslint-disable-line react-hooks/exhaustive-deps

  // Things to bring: one row per item, with the reason in the shopkeeper's words
  const bring = useMemo(() => {
    const m = new Map();
    const put = (id, row) => { const o = m.get(id); m.set(id, o ? { ...o, ...row, asked: Math.max(o.asked || 0, row.asked || 0) } : row); };
    for (const c of cards) {
      if (c.kind === 'running_out' || c.kind === 'finished') put(c.item_id, { ...pickItem(c), left: c.kind === 'finished' ? 0 : c.qty, unit: c.unit });
      if (c.kind === 'asking') put(c.item_id, { ...pickItem(c), asked: c.people });
    }
    for (const x of data?.area?.top || []) if (!x.have) put(x.item_id, { ...pickItem(x), asked: x.searches });
    return [...m.values()].sort((a, b) => (b.asked || 0) - (a.asked || 0) || (a.left ?? 99) - (b.left ?? 99));
  }, [cards, data]);
  const questions = cards.filter((c) => c.kind === 'check' || c.kind === 'keep');
  const soon = cards.filter((c) => c.kind === 'expiring');

  async function share() {
    const text = `${pick(shop.name, shop.name_kn)}: ${t('tb_title')}\n` + bring.map((b) => `• ${nm(b)}`).join('\n');
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); toast({ title: t('tb_copied'), icon: 'Check' }); }
    } catch {}
  }

  return (
    <div className="px-4 pb-28">
      {/* a new shop with nothing on the shelf yet: one clear first job */}
      {empty && (
        <button onClick={onAdd} className="mb-3 flex w-full items-center gap-4 rounded-[24px] bg-pr p-5 text-left text-white active:scale-[.98]">
          <span className="grid h-14 w-14 shrink-0 place-items-center rounded-full bg-white/15"><Icon name="PackagePlus" size={26} /></span>
          <span className="min-w-0 flex-1">
            <span className="block text-[18px] font-bold leading-tight">{t('fd_title')}</span>
            <span className="mt-1 block text-[13.5px] leading-snug text-white/75">{t('fd_sub')}</span>
          </span>
        </button>
      )}
      {/* today's sales on a band of monsoon sky: the one number a shopkeeper checks */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={SPRING}
        className="mt-2 flex items-end justify-between rounded-[26px] bg-sky-light px-5 py-4 text-fg">
        <span>
          <span className="block text-[14px] font-semibold text-fg-2">{t('td_sale')}</span>
          <span className="num block text-[34px] font-bold leading-tight">₹<CountUp value={today?.sales_total || 0} /></span>
        </span>
        <span className="num mb-1.5 rounded-full bg-white/70 px-3 py-1 text-[13px] font-semibold">{t('bn_bills', { n: today?.bills ?? 0 })}</span>
      </motion.div>

      {/* the four jobs, all the same shape: bill (calculator) is the filled one */}
      <div className="mt-3 grid grid-cols-2 gap-2.5">
        <Job icon="Calculator" label={t('td_bill')} onClick={onCalc} i={0} primary />
        <Job icon="Camera" label={t('td_chit')} onClick={onBill} i={1} />
        <Job icon="Mic" label={t('td_speak')} onClick={onSpeak} i={2} />
        <Job icon="Truck" label={t('td_stock')} onClick={onAdd} i={3} />
      </div>

      {/* ask the shop helper (ElevenLabs voice agent): questions, not forms */}
      <motion.button onClick={() => { vibrate(); setCall(true); }}
        initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ ...SPRING, delay: 0.2 }}
        className="mt-2.5 flex w-full items-center gap-3 rounded-[24px] bg-d-1 p-3 pr-4 text-left ring-1 ring-black/[.07] active:bg-d-2">
        <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-sky text-fg"><Icon name="PhoneCall" size={22} /></span>
        <span className="min-w-0 flex-1">
          <span className="block text-[16.5px] font-bold">{t('vc_ask')}</span>
          <span className="block truncate text-[13px] text-fg-2">{t('vc_ask_s')}</span>
        </span>
        <Icon name="ChevronRight" size={20} className="text-fg-3" />
      </motion.button>
      <VoiceCall shop={shop} mode="helper" open={call} onClose={() => setCall(false)} />

      {/* things to bring */}
      <div className="mt-7 flex items-center justify-between gap-3 px-1">
        <h2 className="text-[20px] font-bold">{t('tb_title')}</h2>
        {bring.length > 0 && (
          <button onClick={share} className="flex h-10 items-center gap-1.5 rounded-full bg-d-1 px-3.5 text-[13.5px] font-semibold ring-1 ring-black/[.08] active:bg-d-2"><Icon name="Share2" size={15} />{t('tb_share')}</button>
        )}
      </div>
      <div className="mt-3 overflow-hidden rounded-[24px] bg-d-1 ring-1 ring-black/[.05]">
        {!data && Array.from({ length: 3 }).map((_, i) => <div key={i} className="m-3 h-12 animate-pulse rounded-2xl bg-d-2" />)}
        {data && !bring.length && <div className="p-5 text-[15px] text-fg-2">{t('tb_none')}</div>}
        <AnimatePresence initial={false}>
          {bring.map((b, i) => (
            <motion.div key={b.item_id} layout initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ ...SPRING, delay: Math.min(i, 6) * 0.04 }}
              className="flex items-center gap-3 border-b border-black/[.05] px-3.5 py-3 last:border-0">
              <ItemPic shopId={shop.id} it={b} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[16px] font-semibold leading-tight">{nm(b)}</span>
                <span className={`num block truncate text-[13px] ${b.left === 0 || b.asked ? 'text-hot' : 'text-fg-3'}`}>
                  {[b.asked ? t('tb_asked', { n: b.asked }) : null, b.left === 0 ? t('tb_out') : b.left != null ? t('tb_left', { q: qtyText(b.left, b.unit) }) : null].filter(Boolean).join(' · ')}
                </span>
              </span>
              <button onClick={onAdd} className="flex h-10 shrink-0 items-center gap-1.5 rounded-full bg-pr px-3.5 text-[13.5px] font-semibold text-white"><Icon name="Check" size={15} strokeWidth={2.6} />{t('tb_came')}</button>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* a few yes/no questions, then what to sell first */}
      {(questions.length > 0 || soon.length > 0) && (
        <>
          <h2 className="mt-7 px-1 text-[20px] font-bold">{t('td_look')}</h2>
          <div className="mt-3 space-y-2.5">
            {questions.map((c) => (
              <div key={cardKey(c)} className="flex items-center gap-3 rounded-[22px] bg-d-1 p-3.5 ring-1 ring-black/[.05]">
                <ItemPic shopId={shop.id} it={c} />
                <div className="min-w-0 flex-1">
                  <div className="text-[15px] font-semibold leading-snug">
                    {c.kind === 'check' ? t('td_still', { item: nm(c) }) : t('iv_keep', { name: c.customer || '—', q: c.qty, item: nm(c) })}
                  </div>
                  {resolved[cardKey(c)] ? (
                    <div className="mt-1 text-[13px] text-fg-2">✓ {c.kind === 'check' ? (resolved[cardKey(c)] === 'out' ? t('iv_seen_out') : t('iv_seen')) : resolved[cardKey(c)] === 'accepted' ? t('iv_accept') : t('iv_decline')}</div>
                  ) : (
                    <div className="mt-2 flex gap-2">
                      {c.kind === 'check' ? (<>
                        <Btn primary onClick={() => confirm(c, null)}>{t('td_have')}</Btn>
                        <Btn onClick={() => confirm(c, 0)}>{t('td_gone')}</Btn>
                      </>) : (<>
                        <Btn primary onClick={() => keep(c, 'accepted')}>{t('iv_accept')}</Btn>
                        <Btn onClick={() => keep(c, 'declined')}>{t('iv_decline')}</Btn>
                      </>)}
                    </div>
                  )}
                </div>
              </div>
            ))}
            {soon.length > 0 && (
              <div className="rounded-[22px] bg-d-1 px-4 py-3 ring-1 ring-black/[.05]">
                {soon.map((c) => (
                  <div key={cardKey(c)} className="flex items-center gap-2 py-1 text-[14.5px]">
                    <Icon name="Clock" size={15} className="shrink-0 text-hot" />
                    <span>{t('td_sell_soon', { item: nm(c), d: Math.max(0, daysUntil(c.expiry)) })}</span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}

const pickItem = (c) => ({ item_id: c.item_id, name: c.name, name_kn: c.name_kn, icon: c.icon, has_photo: c.has_photo });
const cardKey = (c) => `${c.kind}-${c.id || c.item_id || 'x'}`;

function ItemPic({ shopId, it }) {
  const [err, setErr] = useState(false);
  return (
    <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-2xl bg-d-2">
      {it.has_photo && !err ? <img src={photoUrl(shopId, it.item_id)} alt="" onError={() => setErr(true)} className="h-full w-full object-cover" />
        : <ItemIcon icon={it.icon || 'Package'} size={40} />}
    </span>
  );
}

function Job({ icon, label, onClick, i, primary }) {
  return (
    <motion.button onClick={onClick} whileTap={{ scale: 0.96 }} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ ...SPRING, delay: i * 0.05 }}
      className={`flex h-[104px] flex-col items-start justify-between rounded-[24px] p-4 text-left ${primary
        ? 'bg-pr text-white shadow-pr'
        : 'bg-d-1 text-fg shadow-[0_2px_0_rgba(11,31,58,.06)] ring-1 ring-fg/[.12] active:bg-d-2'}`}>
      <span className={`grid h-11 w-11 place-items-center rounded-full ${primary ? 'bg-sky text-fg' : 'bg-sky-pale text-fg'}`}>
        <Icon name={icon} size={23} strokeWidth={2.2} />
      </span>
      <span className="text-[17px] font-bold leading-none">{label}</span>
    </motion.button>
  );
}

function Btn({ children, onClick, primary }) {
  return (
    <button onClick={onClick} className={`flex h-10 items-center gap-1.5 rounded-full px-4 text-[14px] font-semibold ${primary ? 'bg-pr text-white' : 'bg-d-2 text-fg active:bg-d-3'}`}>
      {children}
    </button>
  );
}
