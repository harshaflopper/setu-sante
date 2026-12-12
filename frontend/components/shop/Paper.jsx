'use client';
// Daily Shop Paper: one printed newspaper page, read by scrolling, like the paper that comes every morning.
// Made only from this shop's bills, khata and stock plus what people nearby searched for. No charts, no cards.
//   masthead · lead story with a map of who searched · ಮುನ್ನೋಟ (what to bring) · ಹಿನ್ನೋಟ (how the week went)
import { useEffect, useMemo, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Icon, ItemIcon } from '@/components/ui/Icon';
import { speakLong } from '@/lib/feedback';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n';
import { api, rupee } from '@/lib/client';
import { nf } from '@/lib/inventory';
import { UNIT_KN } from '@/lib/units';
import { VoiceCall } from './VoiceCall';

export function Paper({ shop, onAdd }) {
  const { t, lang, pick } = useT();
  const toast = useToast();
  const [p, setP] = useState(null);
  const [busy, setBusy] = useState(false);

  const load = (fresh) => {
    setBusy(true);
    return api(`shop/${shop.id}/paper${fresh ? '?fresh=1' : ''}`).then(setP)
      .catch((e) => toast({ title: t('error'), body: e.message, tone: 'bad' })).finally(() => setBusy(false));
  };
  useEffect(() => { load(false); }, [shop.id]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!p) return <Printing />;

  const f = p.facts, w = p.words || {};
  const kn = lang === 'kn';
  const W = (k) => (kn ? w[`${k}_kn`] : w[`${k}_en`]) || '';
  const nm = (x) => pick(x.name, x.name_kn);
  const serif = kn ? 'font-serifkn' : 'font-[Georgia,serif]';
  const place = pick(f.shop.village || shop.village, f.shop.village_kn || shop.village_kn || f.shop.village || shop.village);
  const day = new Date(f.day + 'T00:00:00');
  const date = kn ? `${KN_DAYS[day.getDay()]}, ${day.getDate()} ${KN_MONTHS[day.getMonth()]} ${day.getFullYear()}`
    : day.toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const dateline = `${place}, ${kn ? `${day.getDate()} ${KN_MONTHS[day.getMonth()]}` : day.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}:`;
  const notHere = f.area.not_here || [];
  const wk = f.week;
  const lead = f.area.missed[0] || (notHere[0] && { ...notHere[0], people: notHere[0].people });
  const dayName = (d) => { const x = new Date(d + 'T00:00:00'); return kn ? KN_DAYS[x.getDay()] : x.toLocaleDateString('en-IN', { weekday: 'long' }); };
  const qty = (q, unit) => `${nf(q)} ${kn ? (unit === 'pc' ? 'ಪೀಸ್' : UNIT_KN[unit] || unit) : unit}`;
  const y = f.sales.yesterday;


  return (
    <div className="pb-28">
      {w.bulletin_kn && <VoiceNote text={w.bulletin_kn} shop={shop} />}

      <motion.article initial={{ opacity: 0, y: 18, scaleY: 0.97 }} animate={{ opacity: 1, y: 0, scaleY: 1 }} transition={{ type: 'spring', damping: 26, stiffness: 170 }}
        style={{ transformOrigin: 'top center' }}
        className="mx-3 rounded-[2px] bg-news px-4 pb-6 pt-2.5 text-news-ink shadow-[0_1px_2px_rgba(0,0,0,.08),0_22px_44px_-18px_rgba(0,0,0,.22)]">

        {/* masthead */}
        <div className="flex items-center justify-between text-[10.5px] font-semibold text-news-ink/70">
          <span>{t('pp_issue', { n: f.edition })}</span>
          <span>{t('np_price')}</span>
        </div>
        <div className="mt-1.5 border-t border-news-ink" />
        <div className="mt-2 flex items-center gap-2">
          <Ear label={t('np_ear_sales')} value={rupee(y.total)} />
          <h1 className={`min-w-0 flex-1 whitespace-nowrap text-center font-black leading-none tracking-tight ${serif} ${kn ? 'text-[35px]' : 'text-[33px]'}`}>{t('pp_name')}</h1>
          <Ear label={t('np_ear_search')} value={nf(f.area.searches_7d)} />
        </div>
        <div className={`mt-1.5 text-center text-[12px] text-news-ink/80 ${serif}`}>{t('np_of_shop', { shop: pick(f.shop.name, f.shop.name_kn) })}</div>
        <div className="mt-2 border-y-[3px] border-double border-news-ink py-[1px]" />
        <div className="flex items-center justify-between gap-2 border-b border-news-ink/50 py-1 text-[11px] font-medium text-news-ink/80">
          <span className="truncate">{date}</span>
          <span className="shrink-0">{t('np_edition', { place })}</span>
        </div>

        {/* lead story */}
        <section className="mt-3.5">
          <Kicker red={!!lead}>{lead ? t('np_k_missing') : f.season ? t('np_k_season') : t('pp_k_lead')}</Kicker>
          <h2 className={`mt-1 text-[29px] font-black leading-[1.14] ${serif}`}>{!lead && f.season ? t('np_season_h', { s: pick(f.season.en, f.season.kn) }) : W('lead')}</h2>
          {!lead && f.season && (
            <p className={`mt-3 text-[16px] leading-[1.62] ${serif}`}><b>{dateline}</b> {pick(f.season.tip_en, f.season.tip_kn)}</p>
          )}
          {lead && (
            <figure className="mt-3">
              <DotMap dots={f.area.dots || []} item={lead} icon={p.icons?.[lead.item_id]} serif={serif} />
            </figure>
          )}
          {(lead || !f.season) && (
            <p className={`mt-2.5 text-[15px] leading-[1.55] ${serif}`}>
              <b>{dateline}</b>{' '}
              {lead ? t('np_fact', { n: lead.people, item: nm(lead) }) : W('standfirst')}
            </p>
          )}
          {lead && (
            <div className="mt-3">
              <button onClick={onAdd} className="flex h-[50px] w-full items-center justify-center gap-2 rounded-[14px] bg-news-ink text-[16px] font-bold text-news active:opacity-90">
                <Icon name="Truck" size={19} strokeWidth={2.2} />{t('td_stock')}
              </button>
            </div>
          )}
        </section>

        {/* ===== ಮುನ್ನೋಟ: predictive, what to bring next ===== */}
        <Band serif={serif} title={t('np_pred')} sub={t('np_pred_s')} />
        {notHere.filter((x) => x.item_id !== lead?.item_id).length > 0 && (
          <section>
            <h3 className={`text-[20px] font-black leading-[1.25] ${serif}`}>{t('np_nh_h')}</h3>
            <div className="mt-2 divide-y divide-news-ink/20 border-y border-news-ink/50">
              {notHere.filter((x) => x.item_id !== lead?.item_id).slice(0, 4).map((x, i) => (
                <div key={x.item_id} className="flex items-center gap-2.5 py-2">
                  <span className="num w-4 shrink-0 text-[13px] font-bold text-news-ink/60">{i + 2}</span>
                  <ItemIcon icon={p.icons?.[x.item_id]} id={x.item_id} size={34} className="shrink-0" />
                  <span className="min-w-0 flex-1">
                    <span className={`block truncate text-[15.5px] font-bold leading-tight ${serif}`}>{nm(x)}</span>
                    <span className={`block text-[12px] leading-snug ${x.nowhere ? 'font-bold text-news-red' : 'text-news-ink/70'}`}>{t(x.nowhere ? 'np_nh_nowhere' : 'np_nh_else')}</span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="num block text-[18px] font-black leading-none">{nf(x.people)}</span>
                    <span className="block text-[10.5px] text-news-ink/65">{t('np_nh_people')}</span>
                  </span>
                </div>
              ))}
            </div>
            
          </section>
        )}
        {f.running_out.length > 0 && (
          <section className="mt-5">
            <h3 className={`text-[18px] font-black leading-tight ${serif}`}>{t('np_end_h')}</h3>
            <div className="mt-1.5 divide-y divide-news-ink/20 border-y border-news-ink/40">
              {f.running_out.slice(0, 3).map((x) => (
                <div key={x.item_id} className="flex items-center gap-2 py-2">
                  <span className="min-w-0 flex-1">
                    <span className={`block text-[15px] font-bold leading-tight ${serif}`}>{nm(x)}</span>
                    <span className="block text-[12px] text-news-ink/75">{t('np_end_row', { d: nf(Math.max(1, Math.round(x.days_left))) })}</span>
                  </span>
                  <span className="shrink-0 bg-news-ink px-1.5 py-0.5 text-[12px] font-bold text-news">{t('np_end_bring', { q: qty(x.bring, x.unit) })}</span>
                </div>
              ))}
            </div>
          </section>
        )}

        {f.season && (
          <p className={`mt-3 border-l-[3px] border-news-red pl-2.5 text-[13.5px] leading-[1.5] ${serif}`}>
            <b>{t('np_season_h', { s: pick(f.season.en, f.season.kn) })}.</b> {pick(f.season.tip_en, f.season.tip_kn)}
          </p>
        )}

        {/* ===== ಹಿನ್ನೋಟ: descriptive, how the shop did this week ===== */}
        {wk && (wk.bills > 0 || f.udhaar.outstanding > 0) && (
          <>
            <Band serif={serif} title={t('np_desc')} sub={t('np_desc_s')} />
            {wk.bills > 0 && (
              <section>
                <h3 className={`text-[22px] font-black leading-tight ${serif}`}>{t('np_week_h', { amt: rupee(wk.total) })}</h3>
                <p className={`mt-1 text-[15px] leading-[1.55] ${serif}`}>
                  <b>{dateline}</b> {t('np_week_s', { n: nf(wk.bills), day: wk.best_day ? dayName(wk.best_day.day) : '', amt: wk.best_day ? rupee(wk.best_day.total) : '' })}{' '}
                  {t('np_modes', { c: rupee(wk.modes.cash || 0), u: rupee(wk.modes.upi || 0), k: rupee(wk.modes.khata || 0) })}
                </p>
              </section>
            )}
            {wk.top.length > 0 && (
              <section className="mt-4 border-[1.5px] border-news-ink">
                <div className={`bg-news-ink px-2.5 py-1.5 text-[16px] font-bold text-news ${serif}`}>{t('np_top_h')}</div>
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-news-ink/40 text-[11px] text-news-ink/70">
                      <th className="py-1 pl-2.5 text-left font-semibold">{t('np_t_item')}</th>
                      <th className="py-1 text-right font-semibold">{t('np_t_qty')}</th>
                      <th className="py-1 pr-2.5 text-right font-semibold">{t('np_t_amt')}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {wk.top.slice(0, 4).map((x, i) => (
                      <tr key={x.item_id || x.name} className="border-b border-news-ink/15 last:border-0">
                        <td className={`py-[7px] pl-2.5 text-[14px] leading-tight ${serif}`}><span className="num mr-1.5 text-news-ink/55">{i + 1}.</span>{nm(x)}</td>
                        <td className="num whitespace-nowrap py-[7px] pl-1 text-right text-[13px]">{qty(x.qty, x.unit)}</td>
                        <td className="num whitespace-nowrap py-[7px] pl-2 pr-2.5 text-right text-[14px] font-bold">{rupee(x.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </section>
            )}
            {(wk.slow.length > 0 || f.expiring.length > 0) && (
              <div className="mt-4 grid grid-cols-2">
                <div className="pr-3">
                  {wk.slow.length > 0 && <>
                    <h3 className={`text-[16px] font-black leading-tight ${serif}`}>{t('np_slow_h')}</h3>
                    {wk.slow.slice(0, 2).map((x) => (
                      <p key={x.item_id} className={`mt-1.5 text-[13.5px] leading-[1.45] ${serif}`}><b>{nm(x)}</b>: {t('np_slow_row', { s: nf(x.sold), q: qty(x.qty, x.unit) })}</p>
                    ))}
                  </>}
                </div>
                <div className="border-l border-news-ink/30 pl-3">
                  {f.expiring.length > 0 && <>
                    <h3 className={`text-[16px] font-black leading-tight ${serif}`}>{t('np_exp_h')}</h3>
                    {f.expiring.slice(0, 2).map((x) => (
                      <p key={x.item_id} className={`mt-1.5 text-[13.5px] leading-[1.45] ${serif}`}><b>{nm(x)}</b>: {t('np_exp_row', { d: nf(Math.max(0, x.days_left)) })}</p>
                    ))}
                  </>}
                </div>
              </div>
            )}
            {f.udhaar.outstanding > 0 && (
              <section className="mt-5">
                <h3 className={`text-[18px] font-black leading-tight ${serif}`}>{t('np_udh_h', { amt: rupee(f.udhaar.outstanding) })}</h3>
                <div className="mt-1.5 divide-y divide-news-ink/20 border-y border-news-ink/40">
                  {f.udhaar.top.slice(0, 3).map((x) => (
                    <div key={x.name} className="flex items-baseline gap-2 py-2">
                      <span className={`min-w-0 flex-1 truncate text-[15px] font-bold ${serif}`}>{x.name}</span>
                      {x.promise_on && x.promise_on <= f.day && <span className="shrink-0 text-[11.5px] font-bold text-news-red">{t('np_udh_promise')}</span>}
                      <span className="num shrink-0 text-[14px] font-bold">{rupee(x.balance)}</span>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}

        {/* footer */}
        <div className="mt-5 flex items-center justify-between gap-2 border-t-[3px] border-double border-news-ink pt-2">
          <span className={`text-[13px] font-bold ${serif}`}>{t('np_next')}</span>
          <button onClick={() => load(true)} disabled={busy}
            className="flex h-9 shrink-0 items-center gap-1.5 rounded-full border border-news-ink/40 px-3 text-[12.5px] font-semibold text-news-ink/80 active:bg-news-ink/5 disabled:opacity-50">
            <Icon name="RefreshCw" size={13} className={busy ? 'animate-spin' : ''} />{t('pp_new')}
          </button>
        </div>
      </motion.article>
    </div>
  );
}

/** per kg / per l for loose items kept in g / ml, the way prices are said */
const per = (unit, kn) => (unit === 'g' ? (kn ? 'ಕೆಜಿ' : 'kg') : unit === 'ml' ? (kn ? 'ಲೀ' : 'l') : kn ? UNIT_KN[unit] || unit : unit);
const money = (p, unit) => rupee(unit === 'g' || unit === 'ml' ? Math.round(p * 1000) : p);

function Ear({ label, value }) {
  return (
    <div className="w-[68px] shrink-0 border border-news-ink/60 px-1 py-1 text-center">
      <div className="text-[9.5px] leading-tight text-news-ink/70">{label}</div>
      <div className="num mt-0.5 text-[14px] font-bold leading-none">{value}</div>
    </div>
  );
}

/** Newspaper map: the shop in the middle, one dot per person nearby who searched for the item this week. */
function DotMap({ dots, item, icon, serif }) {
  const { t } = useT();
  // zoom to where the people actually are, with rings at round distances
  const far = Math.max(400, ...dots.map((d) => Math.hypot(d.x * 0.6, d.y)));
  const R = far * 1.12;
  const W = 320, H = 170, cx = W / 2, cy = H / 2, k = (H / 2 - 10) / R;
  const pts = dots.map((d) => ({ x: cx + Math.max(-R * 1.7, Math.min(R * 1.7, d.x)) * k, y: cy - Math.max(-R, Math.min(R, d.y)) * k }));
  const step = R > 2200 ? 1000 : R > 1100 ? 500 : 250;
  const rings = [1, 2, 3, 4].map((i) => i * step).filter((m) => m < R * 1.6);
  const lbl = (m) => (m >= 1000 ? `${m / 1000} km` : `${m} m`);
  return (
    <div className="relative overflow-hidden border border-news-ink/40 bg-[#EFE8D8]">
      <svg viewBox={`0 0 ${W} ${H}`} className="block h-auto w-full" aria-hidden>
        {rings.map((m) => <circle key={m} cx={cx} cy={cy} r={m * k} fill="none" stroke="#1d1a14" strokeOpacity=".22" strokeDasharray="3 3" />)}
        {rings.filter((m) => cy - m * k > 8).map((m) => <text key={`t${m}`} x={cx} y={cy - m * k - 2} fontSize="8" textAnchor="middle" fill="#1d1a14" fillOpacity=".6">{lbl(m)}</text>)}
        {pts.map((p, i) => <circle key={i} cx={p.x} cy={p.y} r="4.2" fill="#B3261E" fillOpacity=".78" stroke="#EFE8D8" strokeWidth="1" />)}
        <rect x={cx - 7} y={cy - 7} width="14" height="14" fill="#1d1a14" />
        <path d={`M${cx - 9} ${cy - 7} L${cx} ${cy - 14} L${cx + 9} ${cy - 7} Z`} fill="#1d1a14" />
      </svg>
      <div className="absolute left-2 top-2 flex items-center gap-2 bg-[#EFE8D8]/90 pr-2">
        <ItemIcon icon={icon} id={item.item_id} size={38} className="shrink-0" />
        <span className="leading-none">
          <span className="num block text-[30px] font-black">{item.people}</span>
          <span className={`block text-[11px] font-bold ${serif}`}>{t('np_nh_people')}</span>
        </span>
      </div>
      <div className="absolute bottom-1.5 right-2 flex items-center gap-3 text-[10px] font-semibold text-news-ink/75">
        <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 bg-news-ink" />{t('np_map_shop')}</span>
        <span className="flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full bg-news-red" />{t('np_map_dot')}</span>
      </div>
    </div>
  );
}

const KN_DAYS = ['ಭಾನುವಾರ', 'ಸೋಮವಾರ', 'ಮಂಗಳವಾರ', 'ಬುಧವಾರ', 'ಗುರುವಾರ', 'ಶುಕ್ರವಾರ', 'ಶನಿವಾರ'];
const KN_MONTHS = ['ಜನವರಿ', 'ಫೆಬ್ರವರಿ', 'ಮಾರ್ಚ್', 'ಏಪ್ರಿಲ್', 'ಮೇ', 'ಜೂನ್', 'ಜುಲೈ', 'ಆಗಸ್ಟ್', 'ಸೆಪ್ಟೆಂಬರ್', 'ಅಕ್ಟೋಬರ್', 'ನವೆಂಬರ್', 'ಡಿಸೆಂಬರ್'];

/** A section band like the coloured strip over each page section of a Kannada daily. */
function Band({ title, sub, serif }) {
  return (
    <div className="mb-3 mt-7">
      <div className="flex items-stretch">
        <span className={`bg-news-red px-2.5 py-1 text-[19px] font-black leading-tight text-white ${serif}`}>{title}</span>
        <span className={`flex flex-1 items-center border-y-2 border-r-2 border-news-red px-2.5 text-[14px] font-bold text-news-red ${serif}`}>{sub}</span>
      </div>
    </div>
  );
}

function Kicker({ children, red }) {
  return (
    <div className="flex items-center gap-2">
      <span className={`text-[11.5px] font-bold tracking-[.04em] ${red ? 'text-news-red' : 'text-news-ink/75'}`}>{children}</span>
      <span className={`h-px flex-1 ${red ? 'bg-news-red/40' : 'bg-news-ink/25'}`} />
    </div>
  );
}

function SectionHead({ children, serif }) {
  return (
    <div className="mb-3 mt-6 flex items-center gap-3">
      <span className="h-[2px] flex-1 bg-news-ink" />
      <span className={`text-[17px] font-black ${serif}`}>{children}</span>
      <span className="h-[2px] flex-1 bg-news-ink" />
    </div>
  );
}

/** The paper being printed: masthead lines and grey type blocks, so the wait looks like the paper. */
function Printing() {
  const { t } = useT();
  return (
    <div className="px-3">
      <div className="rounded-[2px] bg-news px-4 pb-8 pt-4 shadow-[0_1px_2px_rgba(0,0,0,.08)]">
        <div className="mx-auto h-8 w-44 animate-pulse rounded bg-news-ink/10" />
        <div className="mt-3 border-y-[3px] border-double border-news-ink/30 py-[1px]" />
        <div className="mt-4 h-6 w-4/5 animate-pulse rounded bg-news-ink/10" />
        <div className="mt-2 h-6 w-3/5 animate-pulse rounded bg-news-ink/10" />
        <div className="mt-4 h-[140px] animate-pulse bg-news-ink/[.07]" />
        {[90, 100, 95, 70].map((x, i) => <div key={i} className="mt-2.5 h-3 animate-pulse rounded bg-news-ink/10" style={{ width: `${x}%` }} />)}
      </div>
      <div className="mt-3 text-center text-[13px] text-fg-3">{t('pp_printing')}</div>
    </div>
  );
}

/**
 * Listen button shaped like a WhatsApp voice note: everyone knows a round play button next to a waveform
 * plays a recorded message. Tapping it calls the ElevenLabs news agent: Aisiri reads the bulletin in Kannada and the
 * shopkeeper can talk back. With no internet or no agent, the phone's own Kannada voice reads it instead.
 */
function VoiceNote({ text, shop }) {
  const [call, setCall] = useState(false);
  const { t } = useT();
  const toast = useToast();
  const [playing, setPlaying] = useState(false);
  const [at, setAt] = useState(0);
  const stopRef = useRef(null);
  const dur = Math.min(120, Math.max(20, Math.round(text.length / 13)));
  const bars = useMemo(() => {
    let s = text.length || 7;
    return Array.from({ length: 30 }, (_, i) => { s = (s * 9301 + 49297) % 233280; return 0.28 + 0.72 * Math.abs(Math.sin(i * 0.55 + (s / 233280) * 2.4)); });
  }, [text]);
  useEffect(() => () => stopRef.current?.(), []);
  useEffect(() => {
    if (!playing) return undefined;
    const start = Date.now();
    const id = setInterval(() => setAt(Math.min(dur, (Date.now() - start) / 1000)), 250);
    return () => clearInterval(id);
  }, [playing, dur]);

  const phoneVoice = () => {
    const stop = speakLong(text, 'kn', () => { setPlaying(false); setAt(0); });
    if (!stop) { toast({ title: t('pp_no_voice'), body: t('pp_no_voice_s') }); return; }
    stopRef.current = stop; setAt(0); setPlaying(true);
  };
  const toggle = () => {
    if (playing) { stopRef.current?.(); setPlaying(false); setAt(0); return; }
    if (shop && navigator.onLine !== false) { setCall(true); return; }
    const stop = speakLong(text, 'kn', () => { setPlaying(false); setAt(0); });
    if (!stop) { toast({ title: t('pp_no_voice'), body: t('pp_no_voice_s') }); return; }
    stopRef.current = stop; setAt(0); setPlaying(true);
  };
  const clock = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
  const done = playing ? at / dur : 0;

  return (
    <div className="px-4 pb-4">
      <button onClick={toggle} aria-label={t('pp_listen')}
        className="flex w-full items-center gap-3 rounded-[22px] rounded-tl-[6px] bg-d-1 py-2.5 pl-2.5 pr-4 text-left shadow-[0_1px_0_rgba(0,0,0,.05)] ring-1 ring-black/[.07] active:bg-d-2">
        <span className="grid h-[52px] w-[52px] shrink-0 place-items-center rounded-full bg-pr text-white">
          <Icon name={playing ? 'Pause' : 'Play'} size={22} fill="currentColor" strokeWidth={0} className={playing ? '' : 'translate-x-[2px]'} />
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex h-7 items-center gap-[2.5px]" aria-hidden>
            {bars.map((h, i) => (
              <span key={i} className={`w-[3px] shrink-0 rounded-full transition-colors ${i / bars.length < done ? 'bg-fg' : 'bg-fg/25'}`} style={{ height: `${h * 100}%` }} />
            ))}
          </span>
          <span className="mt-1 flex items-center justify-between gap-2">
            <span className="truncate text-[14.5px] font-bold">{t(playing ? 'pp_playing' : 'pp_listen')}</span>
            <span className="num shrink-0 text-[12.5px] text-fg-3">{clock(playing ? at : dur)}</span>
          </span>
          <span className="mt-0.5 block truncate text-[12.5px] text-fg-3">{t('pp_talkback')}</span>
        </span>
      </button>
      {shop && <VoiceCall shop={shop} mode="news" open={call} onClose={() => setCall(false)} onFail={() => { setCall(false); phoneVoice(); }} />}
    </div>
  );
}
