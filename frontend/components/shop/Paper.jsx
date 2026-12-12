'use client';
// Daily Shop Paper: one printed newspaper page, read by scrolling, like the paper that comes every morning.
// Made only from this shop's bills, khata and stock plus what people nearby searched for. No charts, no cards.
//   masthead with ears · lead story · news in brief (two columns) · today's rates box · Wanted classifieds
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
  const date = day.toLocaleDateString(kn ? 'kn-IN' : 'en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const dateline = `${place}, ${day.toLocaleDateString(kn ? 'kn-IN' : 'en-IN', { day: 'numeric', month: 'short' })}:`;
  const lead = f.area.missed[0];
  const alsoMissed = f.area.missed.slice(1, 4);
  const y = f.sales.yesterday;
  const vs = f.sales.avg_per_day && y.total ? Math.round(((y.total - f.sales.avg_per_day) / f.sales.avg_per_day) * 100) : null;
  const list = (xs) => xs.map(nm).join(', ');

  // news in brief, each a short headline + two or three plain sentences; balanced into two columns
  const briefs = [];
  if (y.bills > 0 || f.sales.avg_per_day > 0) {
    briefs.push({ k: 'sales', h: t('np_b_sales_h', { amt: rupee(y.total) }),
      body: [t('np_b_sales', { n: y.bills, amt: rupee(y.total) }), vs != null && Math.abs(vs) >= 3 ? t(vs > 0 ? 'np_b_up' : 'np_b_down', { p: Math.abs(vs) }) : null] });
  }
  if (f.udhaar.outstanding > 0) {
    briefs.push({ k: 'udhaar', h: t('np_b_udhaar_h'),
      body: [t('np_b_udhaar', { n: f.udhaar.people, amt: rupee(f.udhaar.outstanding) }),
        f.udhaar.top.length ? t('np_b_udhaar_top', { list: f.udhaar.top.map((x) => `${x.name} ${rupee(x.balance)}`).join(', ') }) : null,
        f.udhaar.collected_7d > 0 ? t('np_b_got', { amt: rupee(f.udhaar.collected_7d) }) : null] });
  }
  if (f.shelf?.items > 0) {
    briefs.push({ k: 'shelf', h: t('np_b_shelf_h', { n: f.shelf.items }),
      body: [f.shelf.added_7d?.length ? t('np_b_shelf_new', { list: list(f.shelf.added_7d) }) : t('np_b_shelf_s')] });
  }
  if (f.sales.top.length) briefs.push({ k: 'top', h: t('np_b_top_h'), body: [t('np_b_top', { list: list(f.sales.top.slice(0, 3)) })] });
  if (f.running_out.length) {
    briefs.push({ k: 'ending', h: t('np_b_ending_h'),
      body: f.running_out.slice(0, 3).map((x) => t(x.days_left < 1 ? 'np_b_ending_today' : 'np_b_ending', { item: nm(x), d: nf(Math.max(1, Math.round(x.days_left))) })) });
  }
  if (f.expiring.length) {
    briefs.push({ k: 'soon', h: t('np_b_soon_h'),
      body: f.expiring.slice(0, 3).map((x) => t('np_b_soon', { item: nm(x), d: Math.max(0, x.days_left) })) });
  }
  if (f.slow.length) {
    briefs.push({ k: 'slow', h: t('np_b_slow_h'),
      body: [t('np_b_slow', { amt: rupee(f.slow.reduce((s, x) => s + x.value, 0)), list: list(f.slow.slice(0, 3)) })] });
  }
  const cols = [[], []], len = [0, 0];
  for (const b of briefs) { const c = len[0] <= len[1] ? 0 : 1; cols[c].push(b); len[c] += 40 + b.body.filter(Boolean).join(' ').length; }

  const rates = p.rates || [];
  const wanted = f.area.searched.slice(0, 6);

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
              <div className="relative grid h-[150px] place-items-center overflow-hidden bg-[#E7E0D0]">
                <ItemIcon icon={p.icons?.[lead.item_id]} id={lead.item_id} size={130} />
              </div>
              <figcaption className={`mt-1.5 border-b border-news-ink/25 pb-1.5 text-[12px] italic leading-snug text-news-ink/75 ${serif}`}>
                {t('np_caption', { item: nm(lead), n: lead.people })}
              </figcaption>
            </figure>
          )}
          {(lead || !f.season) && (
            <p className={`mt-3 text-[16px] leading-[1.62] ${serif}`}>
              <b>{dateline}</b>{' '}
              {lead ? `${t('np_fact', { n: lead.people, item: nm(lead) })} ${t('np_then')}` : W('standfirst')}
            </p>
          )}
          {alsoMissed.length > 0 && (
            <p className={`mt-2 text-[16px] leading-[1.62] ${serif}`}>
              {t('np_also', { list: alsoMissed.map((m) => t('np_also_one', { item: nm(m), n: m.people })).join(', ') })}
            </p>
          )}
          {lead && (
            <div className="mt-3.5">
              <button onClick={onAdd} className="flex h-[52px] w-full items-center justify-center gap-2 rounded-[14px] bg-news-ink text-[16px] font-bold text-news active:opacity-90">
                <Icon name="Truck" size={19} strokeWidth={2.2} />{t('td_stock')}
              </button>
              <p className="mt-1.5 text-center text-[12px] leading-snug text-news-ink/70">{t('np_came_s')}</p>
            </div>
          )}
        </section>

        {/* news in brief */}
        {briefs.length > 0 && (
          <>
            <SectionHead serif={serif}>{t('np_brief')}</SectionHead>
            <div className="grid grid-cols-2">
              {cols.map((c, i) => (
                <div key={i} className={`space-y-3.5 ${i ? 'border-l border-news-ink/30 pl-3' : 'pr-3'}`}>
                  {c.map((b) => (
                    <div key={b.k}>
                      <h3 className={`text-[15px] font-bold leading-[1.3] ${serif}`}>{b.h}</h3>
                      <p className={`mt-1 text-[13.5px] leading-[1.5] text-news-ink/90 ${serif}`}>{b.body.filter(Boolean).join(' ')}</p>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          </>
        )}

        {/* the season box, when the lead is about missed demand */}
        {lead && f.season && (
          <section className="mt-6 border-y-2 border-news-ink py-3">
            <div className={`text-[13px] font-bold uppercase tracking-[.12em] text-news-ink/70`}>{t('np_k_season')}</div>
            <h3 className={`mt-1 text-[20px] font-black leading-tight ${serif}`}>{t('np_season_h', { s: pick(f.season.en, f.season.kn) })}</h3>
            <p className={`mt-1.5 text-[14.5px] leading-[1.55] ${serif}`}>{pick(f.season.tip_en, f.season.tip_kn)}</p>
          </section>
        )}

        {/* the shops around: who else is on Setu Santhe near you */}
        {f.neighbours?.length > 0 && (
          <>
            <SectionHead serif={serif}>{t('np_around')}</SectionHead>
            <div className="divide-y divide-news-ink/20 border-y border-news-ink/40">
              {f.neighbours.map((x) => (
                <div key={x.id} className="flex items-baseline gap-2 py-2">
                  <span className={`min-w-0 flex-1 truncate text-[15px] font-bold ${serif}`}>{pick(x.name, x.name_kn)}</span>
                  <span className="shrink-0 text-[12px] text-news-ink/70">{t('np_around_n', { n: x.items })}</span>
                  <span className="num w-[58px] shrink-0 text-right text-[12.5px] font-semibold">{x.m < 1000 ? `${x.m} m` : `${(x.m / 1000).toFixed(1)} km`}</span>
                </div>
              ))}
            </div>
            <p className={`mt-1.5 text-[12px] italic leading-snug text-news-ink/70 ${serif}`}>{t('np_around_s')}</p>
          </>
        )}

        {/* today's rates: the box every Kannada paper carries, here with this shop's own prices */}
        {rates.length > 0 && (
          <section className="mt-6 border-[1.5px] border-news-ink">
            <div className="flex items-baseline justify-between gap-2 bg-news-ink px-2.5 py-1.5 text-news">
              <span className={`text-[17px] font-bold ${serif}`}>{t('np_rates')}</span>
              <span className="text-[11px] opacity-80">{t('np_rates_s', { n: Math.max(...rates.map((r) => Number(r.shops))) })}</span>
            </div>
            <table className="w-full">
              <thead>
                <tr className="border-b border-news-ink/40 text-[11px] text-news-ink/70">
                  <th className="py-1 pl-2.5 text-left font-semibold">{t('np_r_item')}</th>
                  <th className="py-1 text-right font-semibold">{t('np_r_mine')}</th>
                  <th className="py-1 pr-2.5 text-right font-semibold">{t('np_r_near')}</th>
                </tr>
              </thead>
              <tbody>
                {rates.map((r) => {
                  const mine = Number(r.mine), lo = Number(r.lo), hi = Number(r.hi);
                  const mark = mine > lo && mine >= hi ? '▲' : mine < hi && mine <= lo ? '▼' : '';
                  return (
                    <tr key={r.item_id} className="border-b border-news-ink/15 last:border-0">
                      <td className={`py-[7px] pl-2.5 text-[14px] leading-tight ${serif}`}>{nm(r)}<span className="text-[11px] text-news-ink/60"> /{per(r.unit, kn)}</span></td>
                      <td className="num py-[7px] text-right text-[14px] font-bold">
                        <span className="inline-block w-3 text-[10px] font-normal">{mark}</span>{money(mine, r.unit)}
                      </td>
                      <td className="num py-[7px] pr-2.5 text-right text-[13.5px] text-news-ink/75">
                        {lo === hi ? money(lo, r.unit) : `${money(lo, r.unit)}–${money(hi, r.unit).replace('₹', '')}`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="border-t border-news-ink/40 px-2.5 py-1 text-[10.5px] leading-snug text-news-ink/70">{t('np_r_key')}</div>
          </section>
        )}

        {/* Wanted: what people nearby looked for, as classified ads */}
        {wanted.length > 0 && (
          <>
            <SectionHead serif={serif}>{t('np_wanted')}</SectionHead>
            <p className="-mt-1 mb-2.5 text-center text-[11.5px] text-news-ink/70">{t('np_wanted_s')}</p>
            <div className="grid grid-cols-2 gap-2">
              {wanted.map((s) => {
                const have = s.have > 0, none = !have && s.not_found + s.asks > 0;
                return (
                  <div key={s.item_id} className="border border-news-ink/55 px-2 py-2">
                    <div className="flex items-center gap-1.5">
                      <ItemIcon icon={p.icons?.[s.item_id]} id={s.item_id} size={30} className="shrink-0" />
                      <span className={`min-w-0 text-[14px] font-bold leading-tight ${serif}`}>{nm(s)}</span>
                    </div>
                    <div className={`mt-1.5 text-[12px] leading-snug text-news-ink/80 ${serif}`}>{t('np_w_people', { n: s.searches + s.asks })}</div>
                    <div className={`mt-0.5 text-[12px] font-bold leading-snug ${none ? 'text-news-red' : ''}`}>
                      {have ? t('np_w_have') : none ? t('np_w_none') : t('np_w_else')}
                    </div>
                  </div>
                );
              })}
            </div>
          </>
        )}

        {/* footer */}
        <div className="mt-6 border-t-[3px] border-double border-news-ink pt-2.5 text-center">
          <div className={`text-[15px] font-bold ${serif}`}>{t('np_next')}</div>
          <div className="mx-auto mt-1 max-w-[290px] text-[11px] leading-snug text-news-ink/60">{t('pp_footer')}</div>
          <button onClick={() => load(true)} disabled={busy}
            className="mx-auto mt-3 flex h-10 items-center gap-1.5 rounded-full border border-news-ink/40 px-4 text-[13px] font-semibold text-news-ink/80 active:bg-news-ink/5 disabled:opacity-50">
            <Icon name="RefreshCw" size={14} className={busy ? 'animate-spin' : ''} />{t('pp_new')}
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
