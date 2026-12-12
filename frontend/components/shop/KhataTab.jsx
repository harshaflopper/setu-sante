'use client';
// Khata (udhaar book), cut down to what a shopkeeper does with it:
//   see how much is out and who owes it, speak to write ("Ravi 200 saala"), open a person to write money in or out.
// Reminder SMS go out by themselves for people with a phone number; there is no reminders screen to manage.
import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Icon } from '@/components/ui/Icon';
import { HoldMic } from '@/components/ui/HoldMic';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n';
import { ago, api, rupee, vibrate } from '@/lib/client';
import { CountUp } from '@/components/ui/kit';

const fmtPhone = (p) => (p ? `${p.slice(0, 5)} ${p.slice(5)}` : '');
const dateText = (iso, lang) => new Date(iso).toLocaleDateString(lang === 'kn' ? 'kn-IN' : 'en-IN', { day: 'numeric', month: 'short' });
const daysSince = (iso) => (iso ? Math.floor((Date.now() - new Date(iso)) / 864e5) : null);

export function KhataTab({ shop, version, onChanged }) {
  const { t } = useT();
  const toast = useToast();
  const [data, setData] = useState(null);
  const [busy, setBusy] = useState(false);
  const [plan, setPlan] = useState(null);      // what the voice understood, waiting for Save
  const [open, setOpen] = useState(null);      // person sheet
  const [settled, setSettled] = useState(false);

  const load = () => api(`shop/${shop.id}/khata`).then(setData).catch((e) => toast({ title: t('error'), body: e.message, tone: 'bad' }));
  useEffect(() => { load(); }, [shop.id, version]); // eslint-disable-line react-hooks/exhaustive-deps

  const owe = useMemo(() => (data?.people || []).filter((p) => p.balance > 0).sort((a, b) => b.balance - a.balance), [data]);
  const rest = useMemo(() => (data?.people || []).filter((p) => !(p.balance > 0)), [data]);

  async function heard({ audio, text }) {
    setBusy(true);
    try {
      const out = await api('ai/khata', { method: 'POST', body: { shop_id: shop.id, audio, text } });
      if (!out.actions.length) { toast({ title: t('kh_not_understood'), body: out.transcript || t('kh_say_hint') }); return; }
      setPlan({ ...out, actions: out.actions.map((a, i) => ({ ...a, key: i, chosen: a.customer || null })) });
    } catch (e) { toast({ title: t('error'), body: e.message, tone: 'bad' }); }
    finally { setBusy(false); }
  }

  async function savePlan() {
    setBusy(true);
    try {
      for (const a of plan.actions) {
        // a second "Guru" is written as "Guru (bus stand)" so the two never mix
        const who = a.chosen ? { customer_id: a.chosen.id } : { name: a.note ? `${a.name} (${a.note})` : a.name };
        const extra = {};
        if (a.chosen && a.note && a.note !== a.chosen.note) extra.note = a.note;
        if (a.promise) extra.promise_on = a.promise;
        if (a.kind === 'promise' || (a.kind === 'phone' && a.chosen)) {
          if (a.chosen) await api('khata/customer', { method: 'POST', body: { shop_id: shop.id, customer_id: a.chosen.id, ...(a.kind === 'phone' ? { phone: a.phone } : {}), ...extra } });
          continue;
        }
        await api('khata', { method: 'POST', body: { shop_id: shop.id, ...who, phone: a.phone || undefined, amount: a.amount, kind: a.kind } });
        if (a.chosen && Object.keys(extra).length) await api('khata/customer', { method: 'POST', body: { shop_id: shop.id, customer_id: a.chosen.id, ...extra } });
      }
      vibrate([15, 40, 15]);
      toast({ title: t('kh_saved', { n: plan.actions.length }) });
      setPlan(null); load(); onChanged?.();
    } catch (e) { toast({ title: t('error'), body: e.message, tone: 'bad' }); }
    finally { setBusy(false); }
  }

  async function remind(id) {
    try {
      const out = await api('khata/remind', { method: 'POST', body: { shop_id: shop.id, customer_ids: [id], kind: 'manual' } });
      vibrate(20); load();
      return out.results;
    } catch (e) { toast({ title: t('error'), body: e.message, tone: 'bad' }); return null; }
  }

  const s = data?.summary;
  const today = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
  const promised = owe.filter((p) => p.promise_on && p.promise_on <= today);
  const ready = plan && plan.actions.every((a) => !a.options.length || a.chosen);

  return (
    <div className="px-4 pb-44">
      {/* how much is out: one number */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="mt-1 rounded-[28px] bg-d-1 ring-1 ring-black/[.05] shadow-e1 px-5 pb-5 pt-4 text-fg">
        <div className="text-[14px] font-semibold text-fg-3">{t('kh_out')}</div>
        <div className="num mt-1 text-[52px] font-bold leading-none tracking-tight">{s ? <>₹<CountUp value={s.outstanding} /></> : '—'}</div>
        {s && <div className="mt-2 text-[14px] text-fg-3">{t('kh_people_owe', { n: s.people })}</div>}
      </motion.div>

      {/* who said they would pay today (or already should have): he would otherwise have to remember this */}
      {promised.length > 0 && (
        <div className="mt-4 rounded-[24px] bg-sky-light p-4">
          <div className="flex items-center gap-2 text-[15px] font-bold text-pr-ink"><Icon name="CalendarCheck" size={18} />{t('kh_promised_today')}</div>
          <div className="mt-2 flex flex-wrap gap-2">
            {promised.map((p) => (
              <button key={p.id} onClick={() => setOpen(p)} className="flex h-11 items-center gap-2 rounded-full bg-white px-3.5 text-[14.5px] font-semibold active:scale-95">
                {p.name}<span className="num text-fg-2">{rupee(p.balance)}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* who owes it, biggest first; tap a person to write money in or out */}
      <h2 className="mt-6 px-1 text-[20px] font-bold">{t('kh_who')}</h2>
      <div className="mt-3">
        {!data && Array.from({ length: 4 }).map((_, i) => <div key={i} className="mb-2 h-[64px] animate-pulse rounded-[20px] bg-d-1" />)}
        {data && !owe.length && <div className="rounded-[24px] bg-d-1 p-5 text-center text-[15px] text-fg-2 ring-1 ring-black/[.05]">{t('kh_nobody')}</div>}
        {owe.length > 0 && (
          <div className="rounded-[24px] bg-d-1 px-3.5 ring-1 ring-black/[.05]">
            {owe.map((p, i) => <Row key={p.id} p={p} i={i} onOpen={() => setOpen(p)} />)}
          </div>
        )}
        {rest.length > 0 && (
          <>
            <button onClick={() => setSettled((v) => !v)} className="mx-auto mt-3 flex h-10 items-center gap-1.5 rounded-full bg-d-1 px-4 text-[13.5px] font-semibold text-fg-2 ring-1 ring-black/[.08] active:bg-d-2">
              {t('kh_settled', { n: rest.length })}<Icon name={settled ? 'ChevronUp' : 'ChevronDown'} size={16} />
            </button>
            {settled && (
              <div className="mt-3 rounded-[24px] bg-d-1 px-3.5 ring-1 ring-black/[.05]">
                {rest.map((p, i) => <Row key={p.id} p={p} i={i} onOpen={() => setOpen(p)} />)}
              </div>
            )}
          </>
        )}
      </div>

      {/* speak: the main way to write in the book */}
      <div className="pointer-events-none fixed inset-x-0 bottom-[86px] z-30 mx-auto flex max-w-md flex-col items-center px-4">
        <div className="mb-2 rounded-full bg-white/95 px-3 py-1 text-[12.5px] font-medium text-fg-2 shadow-e1">{t('kh_say_hint')}</div>
        <div className="pointer-events-auto w-[230px]">
          <HoldMic busy={busy && !plan} onAudio={(audio) => heard({ audio })} onText={(text) => heard({ text })} label={t('kh_hold')} className="h-16 w-full rounded-full text-[16px] shadow-pr" />
        </div>
      </div>

      {/* what was understood: check, then save */}
      <Sheet open={!!plan} onClose={() => setPlan(null)}>
        {plan && (
          <>
            <div className="kick">{t('iv_heard')}</div>
            <div className="mt-1 text-[15px] leading-snug text-fg-2">“{plan.transcript}”</div>
            <div className="mt-4 space-y-2.5">
              {plan.actions.map((a) => {
                const before = a.chosen?.balance ?? 0;
                const after = a.kind === 'credit' ? before + a.amount : a.kind === 'payment' ? before - a.amount : before;
                return (
                  <div key={a.key} className="rounded-[20px] bg-d-2 p-3.5">
                    <div className="flex items-center gap-3">
                      <span className={`num grid h-12 min-w-[76px] place-items-center rounded-2xl px-2 text-[17px] font-semibold ${a.kind === 'payment' ? 'bg-fg text-d-bg' : 'bg-d-3 text-fg'}`}>
                        {a.kind === 'phone' ? <Icon name="Phone" size={19} /> : a.kind === 'promise' ? <Icon name="CalendarCheck" size={19} /> : `${a.kind === 'payment' ? '−' : '+'}${rupee(a.amount)}`}
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[16px] font-semibold">{a.chosen?.name || a.name}{(a.note || a.chosen?.note) && <span className="font-normal text-fg-3"> · {a.note || a.chosen.note}</span>}</div>
                        <div className="text-[12.5px] text-fg-3">
                          {a.kind === 'credit' ? t('kh_k_credit') : a.kind === 'payment' ? t('kh_k_payment') : a.kind === 'promise' ? '' : fmtPhone(a.phone)}
                          {a.promise && <span className="font-semibold text-fg">{a.kind === 'promise' ? '' : ' · '}{t('kh_will_pay', { d: dayName(a.promise) })}</span>}
                          {!a.chosen && !a.options.length && <> · <span className="text-fg">{t('kh_new_person')}</span></>}
                          {a.phone && a.kind !== 'phone' && <> · {fmtPhone(a.phone)}</>}
                        </div>
                      </div>
                      {a.chosen && a.kind !== 'phone' && <div className="num text-right text-[12.5px] text-fg-3">{rupee(before)} →<div className="text-[16px] font-semibold text-fg">{after < 0 ? `+${rupee(-after)}` : rupee(after)}</div></div>}
                    </div>
                    {a.options.length > 0 && (
                      <div className="mt-3">
                        <div className="text-[13px] font-semibold">{t('kh_which', { name: a.name })}</div>
                        <div className="mt-2 flex flex-wrap gap-2">
                          {a.options.map((o) => (
                            <button key={o.id} onClick={() => setPlan((pl) => ({ ...pl, actions: pl.actions.map((x) => (x.key === a.key ? { ...x, chosen: o } : x)) }))}
                              className={`rounded-full px-3 py-2 text-[13px] font-medium ${a.chosen?.id === o.id ? 'bg-pr text-white' : 'bg-d-1 text-fg ring-1 ring-black/[.08]'}`}>
                              {o.name}{o.note ? ` · ${o.note}` : ''}{o.phone ? ` · …${o.phone.slice(-4)}` : ''} · {rupee(o.balance)}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
            <div className="mt-4 flex gap-2.5">
              <button onClick={() => setPlan(null)} className="dbtn-dark h-14 flex-1 text-[16px]">{t('cancel')}</button>
              <button onClick={savePlan} disabled={busy || !ready} className="dbtn-white h-14 flex-[1.6] text-[16px]">
                {busy ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-d-bg border-t-transparent" /> : <Icon name="Check" size={19} />}{t('iv_save')}
              </button>
            </div>
          </>
        )}
      </Sheet>

      <Person shop={shop} person={open} onClose={() => setOpen(null)} onChanged={() => { load(); onChanged?.(); }} remind={remind} smsLive={data?.sms_live} />
    </div>
  );
}

/** One line of the book: name, how long it has been, amount, and › because it opens. */
function Row({ p, i, onOpen }) {
  const { t } = useT();
  const days = daysSince(p.last_entry_at);
  const old = p.balance > 0 && days != null && days >= 30;
  return (
    <motion.button initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: Math.min(i, 8) * 0.03 }} onClick={onOpen}
      className="flex w-full items-center gap-3 border-b border-black/[.05] py-3 text-left last:border-0 active:opacity-70">
      <span className="grid h-11 w-11 shrink-0 place-items-center rounded-full bg-d-2 text-[16px] font-bold">{p.name[0]}</span>
      <span className="min-w-0 flex-1">
        <span className="block truncate text-[16px] font-semibold">{p.name}{p.note && <span className="font-normal text-fg-3"> · {p.note}</span>}</span>
        {p.balance > 0 && p.promise_on ? (
          <span className="mt-0.5 flex items-center gap-1 text-[13px] font-semibold text-pr-ink"><Icon name="CalendarCheck" size={13} />{t('kh_will_pay', { d: dayName(p.promise_on) })}</span>
        ) : p.balance > 0 && days != null && (
          <span className={`mt-0.5 flex items-center gap-1 text-[13px] ${old ? 'font-semibold text-fg' : 'text-fg-3'}`}>
            <Icon name="Clock" size={13} />{t('kh_days', { n: days })}
          </span>
        )}
      </span>
      <span className={`num text-[18px] font-bold ${p.balance > 0 ? '' : 'text-fg-3'}`}>{p.balance > 0 ? rupee(p.balance) : p.balance < 0 ? `+${rupee(-p.balance)}` : '✓'}</span>
      <Icon name="ChevronRight" size={18} className="shrink-0 text-fg-3" />
    </motion.button>
  );
}

function Sheet({ open, onClose, children }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-end justify-center bg-black/40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose}>
          <motion.div initial={{ y: 80 }} animate={{ y: 0 }} exit={{ y: 80 }} transition={{ type: 'spring', damping: 28, stiffness: 320 }} onClick={(e) => e.stopPropagation()}
            className="max-h-[92dvh] w-full max-w-md overflow-y-auto rounded-t-[28px] bg-d-1 p-4 pb-[max(20px,env(safe-area-inset-bottom))] ring-1 ring-black/[.06]">
            <div className="mx-auto mb-4 h-1 w-10 rounded-full bg-d-4" />
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/** One person: what they owe, two big buttons (money came / gave udhaar), remind, and the history. */
function Person({ shop, person, onClose, onChanged, remind, smsLive }) {
  const { t, lang } = useT();
  const toast = useToast();
  const [d, setD] = useState(null);
  const [entry, setEntry] = useState(null);   // 'credit' | 'payment'
  const [amt, setAmt] = useState('');
  const [phone, setPhone] = useState(null);   // editing the phone number
  const [busy, setBusy] = useState(false);
  const [reminding, setReminding] = useState(false);

  const load = () => person && api(`shop/${shop.id}/khata?customer=${person.id}`).then(setD).catch(() => {});
  useEffect(() => { setD(null); setEntry(null); setAmt(''); setPhone(null); load(); }, [person?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const c = d?.customer || person;
  async function write() {
    if (!(Number(amt) > 0)) return;
    setBusy(true);
    try {
      await api('khata', { method: 'POST', body: { shop_id: shop.id, customer_id: person.id, amount: Number(amt), kind: entry } });
      vibrate(15); setEntry(null); setAmt(''); await load(); onChanged();
    } catch (e) { toast({ title: t('error'), body: e.message, tone: 'bad' }); }
    finally { setBusy(false); }
  }
  async function savePhone() {
    try {
      await api('khata/customer', { method: 'POST', body: { shop_id: shop.id, customer_id: person.id, phone } });
      setPhone(null); await load(); onChanged();
    } catch (e) { toast({ title: t('error'), body: e.message, tone: 'bad' }); }
  }
  async function remindNow() {
    setReminding(true);
    const r = await remind(person.id);
    setReminding(false);
    const x = r?.[0];
    if (x) toast({ title: t(`kh_st_${x.status}`), body: x.status === 'dry_run' ? t('kh_dry_done') : x.error, tone: x.status === 'failed' ? 'bad' : undefined });
    load();
  }

  // one timeline: udhaar lines and SMS reminders, newest first
  const timeline = useMemo(() => (d ? [
    ...d.entries.map((e) => ({ ...e, type: 'entry' })),
    ...d.reminders.map((r) => ({ ...r, type: 'sms' })),
  ].sort((a, b) => new Date(b.created_at) - new Date(a.created_at)) : []), [d]);
  const days = c ? daysSince(c.last_entry_at || person?.last_entry_at) : null;

  return (
    <Sheet open={!!person} onClose={onClose}>
      {c && (
        <>
          <div className="flex items-center gap-3">
            <span className="grid h-12 w-12 shrink-0 place-items-center rounded-full bg-d-2 text-[19px] font-bold">{c.name[0]}</span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[20px] font-bold leading-tight">{c.name}</div>
              {c.phone && phone === null && (
                <button onClick={() => setPhone(c.phone)} className="num text-[13.5px] text-fg-3 underline decoration-black/15 underline-offset-2">{fmtPhone(c.phone)}</button>
              )}
            </div>
            {c.phone && (
              <a href={`tel:${c.phone}`} className="flex h-11 items-center gap-1.5 rounded-full bg-d-2 px-4 text-[14px] font-semibold active:bg-d-3">
                <Icon name="Phone" size={16} />{t('kh_call')}
              </a>
            )}
          </div>

          <div className="mt-5 flex items-end justify-between gap-3">
            <div>
              <div className="text-[14px] font-semibold text-fg-2">{c.balance > 0 ? t('kh_owes') : c.balance < 0 ? t('kh_advance') : t('kh_clear')}</div>
              <div className="num mt-1 text-[46px] font-bold leading-none tracking-tight">{rupee(Math.abs(c.balance))}</div>
            </div>
            {c.balance > 0 && days != null && <div className="pb-1 text-[13.5px] text-fg-3">{t('kh_days', { n: days })}</div>}
          </div>

          {entry ? (
            <div className="mt-4 rounded-[20px] bg-d-2 p-3">
              <div className="text-[14px] font-semibold">{t(entry === 'credit' ? 'kh_gave' : 'kh_got')}</div>
              <div className="mt-2 grid grid-cols-4 gap-2">
                {[...(entry === 'payment' && c.balance > 0 ? [c.balance] : []), 50, 100, 200, 500, 1000].filter((v, i, a) => a.indexOf(v) === i && (entry !== 'payment' || v <= Math.max(c.balance, 0) || i === 0)).slice(0, 4).map((v, i) => (
                  <button key={v} onClick={() => setAmt(String(v))} className={`num h-12 rounded-2xl text-[15px] font-bold ${Number(amt) === v ? 'bg-pr text-white' : 'bg-d-1 ring-1 ring-black/[.08]'}`}>
                    {entry === 'payment' && i === 0 && v === c.balance ? t('kh_all') : rupee(v)}
                  </button>
                ))}
              </div>
              <div className="mt-2 flex gap-2">
                <div className="flex h-14 min-w-0 flex-1 items-center rounded-2xl bg-d-1 px-4 ring-1 ring-black/[.08]">
                  <span className="text-[20px] text-fg-3">₹</span>
                  <input autoFocus type="number" inputMode="numeric" value={amt} onChange={(e) => setAmt(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && write()} className="num h-full min-w-0 flex-1 bg-transparent pl-1 text-[24px] font-semibold text-fg outline-none" />
                </div>
                <button onClick={write} disabled={busy || !(Number(amt) > 0)} className="dbtn-white h-14 px-5 text-[15px]">{t('iv_save')}</button>
              </div>
              <div className="mt-2 flex items-center gap-2">
                <button onClick={() => setEntry(null)} className="h-9 px-2 text-[13px] text-fg-3">{t('cancel')}</button>
              </div>
            </div>
          ) : (
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button onClick={() => setEntry('payment')} className="dbtn-white h-14 text-[16px]"><Icon name="ArrowDownLeft" size={19} />{t('kh_got')}</button>
              <button onClick={() => setEntry('credit')} className="dbtn h-14 bg-d-2 text-[16px] text-fg ring-1 ring-black/[.08]"><Icon name="ArrowUpRight" size={19} />{t('kh_gave')}</button>
            </div>
          )}

          {/* reminder: one button when there is a phone; ask for the number only when there is none */}
          {phone !== null || !c.phone ? (
            <div className="mt-3 rounded-[20px] bg-d-2 p-3.5">
              {!c.phone && <div className="mb-2 text-[13px] text-fg-2">{t('kh_phone_why')}</div>}
              <div className="flex gap-2">
                <input type="tel" inputMode="tel" value={phone ?? ''} onChange={(e) => setPhone(e.target.value)} placeholder={t('kh_phone_ph')} className="num h-12 min-w-0 flex-1 rounded-2xl bg-d-1 px-4 text-[17px] text-fg outline-none ring-1 ring-black/[.08] placeholder:text-fg-3" />
                <button onClick={savePhone} disabled={String(phone || '').replace(/\D/g, '').length < 10} className="dbtn-white h-12 px-4 text-[14px]">{t('iv_save')}</button>
              </div>
            </div>
          ) : c.balance > 0 && (
            <>
              <button onClick={remindNow} disabled={reminding} className="dbtn mt-2 h-12 w-full bg-d-1 text-[14.5px] text-fg ring-1 ring-black/[.1] active:bg-d-2">
                {reminding ? <Icon name="Loader2" size={17} className="animate-spin" /> : <Icon name="MessageSquareText" size={17} />}{t('kh_remind_sms')}
              </button>
              <div className="mt-1.5 text-center text-[12px] text-fg-3">
                {c.last_reminded_at ? t('kh_last_sms', { t: ago(c.last_reminded_at, t) }) : t('kh_auto_short')}{!smsLive ? ` · ${t('kh_dry_short')}` : ''}
              </div>
            </>
          )}

          {/* history */}
          <div className="mt-5 kick">{t('kh_history')}</div>
          <div className="mt-2 divide-y divide-black/[.06]">
            {!d && <div className="h-16 animate-pulse rounded-2xl bg-d-2" />}
            {timeline.map((x) => (
              <div key={`${x.type}${x.id}`} className="flex items-center gap-3 py-2.5">
                <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full ${x.type === 'sms' ? 'bg-d-2 text-fg-3' : x.amount < 0 ? 'bg-fg text-d-bg' : 'bg-d-3 text-fg'}`}>
                  <Icon name={x.type === 'sms' ? 'MessageSquareText' : x.amount < 0 ? 'ArrowDownLeft' : x.sale_id ? 'ReceiptText' : 'ArrowUpRight'} size={15} />
                </span>
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14px]">{x.type === 'sms' ? t(`kh_st_${x.status}`) : x.amount < 0 ? t('kh_k_payment') : x.sale_id ? t('kh_k_bill') : t('kh_k_credit')}</div>
                  <div className="text-[11.5px] text-fg-3">{dateText(x.created_at, lang)}{x.type === 'entry' && x.note && !['Paid', 'Udhaar'].includes(x.note) ? ` · ${noteText(x.note, lang)}` : ''}</div>
                </div>
                {x.type === 'entry' && <div className={`num text-[15px] font-semibold ${x.amount < 0 ? '' : 'text-fg-2'}`}>{x.amount < 0 ? `−${rupee(-x.amount)}` : `+${rupee(x.amount)}`}</div>}
              </div>
            ))}
          </div>
        </>
      )}
    </Sheet>
  );
}

// notes are saved in English ("Bill #55", "Paid (cash)"); show the common ones in the shopkeeper's language
const MODE_KN = { cash: 'ನಗದು', upi: 'UPI', khata: 'ಖಾತೆ' };
function dayName(iso) {
  const d = new Date(iso + 'T00:00:00');
  const today = new Date(Date.now() + 5.5 * 3600e3); today.setUTCHours(0, 0, 0, 0);
  const diff = Math.round((d - new Date(today.toISOString().slice(0, 10) + 'T00:00:00')) / 864e5);
  const kn = typeof document !== 'undefined' && document.documentElement.lang === 'kn';
  if (diff === 0) return kn ? 'ಇಂದು' : 'today';
  if (diff === 1) return kn ? 'ನಾಳೆ' : 'tomorrow';
  return d.toLocaleDateString(kn ? 'kn-IN' : 'en-IN', { weekday: 'short', day: 'numeric', month: 'short' });
}

function noteText(n, lang) {
  if (lang !== 'kn') return n;
  return n.replace(/^Bill #(\d+)$/, 'ಬಿಲ್ #$1').replace(/^Paid \((\w+)\)$/, (_, m) => `${MODE_KN[m] || m} ಕೊಟ್ಟರು`);
}
