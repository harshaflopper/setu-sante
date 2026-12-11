'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import Link from 'next/link';
import { Icon } from '@/components/ui/Icon';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n';
import { api, deviceId, flushQueue, haversine, queued, saveShopKey, useShopKey } from '@/lib/client';
import { listen } from '@/lib/realtime';
import { useLive } from '@/components/ui/kit';
import { HomeNow } from './HomeNow';
import { Shelf } from './Shelf';
import { AddStock } from './AddStock';
import { KhataTab } from './KhataTab';
import { Paper } from './Paper';
import { BillFlow } from './BillFlow';
import { CalcBill } from './CalcBill';
import { Settings } from './Settings';
import { JoinShop } from './JoinShop';
import { VoiceCall } from './VoiceCall';
import { findItem } from './Shelf';
import { SaathiMark } from '@/components/ui/SaathiMark';
import { AskShop, AskWaiting, ShopStart, pendingRequest } from './AskShop';

export default function ShopApp() {
  const { t, pick, lang, setLang } = useT();
  const toast = useToast();
  const livePill = useLive();
  const [slug, setSlug] = useState(null);
  const [shop, setShop] = useState(null);
  const [home, setHome] = useState(null);
  const [tab, setTab] = useState('home');
  const [flow, setFlow] = useState(null); // 'chit' | 'voice' | 'stockin'
  const [adding, setAdding] = useState(false);
  const [calc, setCalc] = useState(false);
  const [settings, setSettings] = useState(false);
  const [call, setCall] = useState(false);
  const [focus, setFocus] = useState(null); // an item Saathi asked the shelf to open
  const [allShops, setAllShops] = useState([]);
  const [version, setVersion] = useState(0);
  const [live, setLive] = useState([]);
  const [livePing, setLivePing] = useState(null);
  const [pending, setPending] = useState(0);
  const stockIds = useRef(new Map());
  const [stockN, setStockN] = useState(null);

  // shop from ?shop=slug, else the last one this phone ran, else a request still waiting, else the start screen.
  // A new phone never opens someone else's shop by itself.
  const [gate, setGate] = useState(null); // null | 'start' | 'ask' | 'waiting'
  const [req, setReq] = useState(null);
  useEffect(() => {
    const p = new URLSearchParams(location.search).get('shop');
    const saved = localStorage.getItem('ss_shop');
    const waiting = pendingRequest();
    if (p) setSlug(p);
    else if (waiting) { setReq(waiting); setGate('waiting'); }
    else if (saved) setSlug(saved);
    else setGate('start');
    api('shops?lat=13.3289&lng=77.1207&radius=20000').then(setAllShops).catch(() => {});
  }, []);
  const approved = (r) => {
    if (r.key) saveShopKey({ shop_id: r.shop_id, slug: r.slug, key: r.key });
    localStorage.removeItem('ss_req'); setReq(null); setGate(null);
    toast({ title: t('ak_open'), body: t('ak_open_s'), icon: 'PartyPopper', ms: 6000 });
    setSlug(r.slug);
  };
  // only a phone linked to the shop can open it: the first phone ever is linked by itself, any other types the shop code
  const [join, setJoin] = useState(false);
  const claiming = useRef({});
  const openShop = useCallback(async (sl) => {
    setHome(null); setShop(null); setJoin(false); setStockN(null);
    if (!useShopKey(sl)) {
      try {
        // one claim per shop at a time (React may start this twice): a second claim would replace the code just shown
        claiming.current[sl] ||= api(`shop/${sl}/claim`, { method: 'POST', body: { device: deviceId() } }).finally(() => { delete claiming.current[sl]; });
        const r = await claiming.current[sl];
        saveShopKey(r); useShopKey(sl);
        if (r.code) toast({ title: t('jn_first'), body: t('jn_first_s', { c: r.code }), icon: 'KeyRound' });
      } catch (e) {
        if (e.status === 401) { setJoin(true); return; }
        toast({ title: t('error'), body: e.message, tone: 'bad' }); return;
      }
    }
    try { setShop(await api(`shop/${sl}`)); }
    catch (e) { if (e.status === 401) setJoin(true); else toast({ title: t('error'), body: e.message, tone: 'bad' }); }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    if (!slug) return;
    localStorage.setItem('ss_shop', slug);
    openShop(slug);
  }, [slug, openShop]);

  const loadHome = useCallback(() => {
    if (!shop) return;
    api(`shop/${shop.id}/home`).then(setHome).catch(() => {});
    api(`shop/${shop.id}/stock`).then((rows) => { stockIds.current = new Map(rows.map((r) => [r.item.id, Number(r.qty)])); setStockN(rows.length); }).catch(() => {});
  }, [shop]);
  useEffect(() => { loadHome(); }, [loadHome, version]);
  const refresh = () => setVersion((v) => v + 1);

  // offline queue
  useEffect(() => {
    const upd = () => setPending(queued().length);
    const sync = () => flushQueue().then((n) => { if (n) { toast({ title: `✓ ${n}`, icon: 'CloudUpload' }); refresh(); } upd(); });
    upd(); sync();
    window.addEventListener('online', sync); window.addEventListener('ss-queue', upd);
    const id = setInterval(sync, 20000);
    return () => { window.removeEventListener('online', sync); window.removeEventListener('ss-queue', upd); clearInterval(id); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // realtime: searches near me, new keep-it requests, my stock changing
  useEffect(() => {
    if (!shop) return;
    return listen(`shop-${shop.id}`, [
      // ss_pulse carries no personal data: item names from the catalogue, location rounded to ~500 m.
      // The shop_id filter also brings this shop's own stock changes (in stock or not, no price or count).
      { table: 'ss_pulse', event: 'INSERT', filter: 'kind=eq.search' },
      { table: 'ss_pulse', event: 'INSERT', filter: `shop_id=eq.${shop.id}` },
    ], ({ table, row }) => {
      if (table === 'ss_pulse' && row.kind === 'search') {
        if (row.lat == null || haversine(row, shop) > 6000) return;
        const have = row.item_id ? (stockIds.current.get(row.item_id) || 0) > 0 : false;
        const q = (lang === 'kn' ? row.item_name_kn : row.item_name) || row.item_name || '';
        setLive((l) => [{ id: row.id, q, at: row.created_at, have }, ...l].slice(0, 5));
        setLivePing({ lat: row.lat, lng: row.lng, found: row.found, q, k: row.id });
        livePill({ icon: have ? 'Search' : 'SearchX', tone: have ? null : 'bad', text: t(have ? 'bn_search_have' : 'bn_search_miss', { q }), onClick: () => setTab('home') });
        if (!have) setTimeout(refresh, 800);
      }
      if (table === 'ss_pulse' && row.kind === 'resv') {
        livePill({ icon: 'Hand', text: t('keep_requests'), ms: 6000, onClick: () => setTab('home') });
        try { new Audio('data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=').play().catch(() => {}); } catch {}
        refresh();
      }
      if (table === 'ss_pulse' && row.kind === 'stock') stockIds.current.set(row.item_id, row.found ? 1 : 0);
    });
  }, [shop]); // eslint-disable-line react-hooks/exhaustive-deps

  if (gate === 'start') return <ShopStart shops={allShops} onAsk={() => setGate('ask')} onPick={(sl) => { setGate(null); setSlug(sl); }} />;
  if (gate === 'ask') return <AskShop onBack={() => setGate('start')} onSent={(r) => { setReq(r); setGate('waiting'); }} />;
  if (gate === 'waiting' && req) return <AskWaiting req={req} onApproved={approved} onAgain={(ask) => { setReq(null); setGate(ask ? 'ask' : 'start'); }} />;
  if (join) return <JoinShop slug={slug} shops={allShops} onJoined={() => openShop(slug)} onSwitch={(sl) => (sl === slug ? openShop(sl) : setSlug(sl))} onBack={() => { localStorage.removeItem('ss_shop'); setJoin(false); setSlug(null); setGate('start'); }} />;
  // what Setu Saathi can do on this phone while the call is on
  const saathiTools = {
    setu_open: ({ screen, item }) => {
      setCalc(false); setFlow(null); setAdding(false);
      if (screen === 'bill') setCalc(true);
      else if (screen === 'add_stock') setAdding(true);
      else if (screen === 'shelf') { setTab('stock'); if (item) setFocus({ name: item, at: Date.now() }); }
      else if (['khata', 'paper', 'home'].includes(screen)) setTab(screen);
      return 'opened';
    },
    setu_set_item: async ({ item, price, qty, remove }) => {
      const inv = await api(`shop/${shop.id}/inventory`);
      const it = findItem(inv.items || [], item);
      if (!it) return `not found: no item like "${item}" in this shop`;
      if (remove) {
        await api('stock/remove', { method: 'POST', body: { shop_id: shop.id, item_id: it.item_id } });
        setTab('stock'); refresh();
        return `removed ${it.name}`;
      }
      const done = [];
      if (qty != null && Number(qty) >= 0) { await api('stock/confirm', { method: 'POST', body: { shop_id: shop.id, item_id: it.item_id, qty: Number(qty) } }); done.push(`count ${qty}`); }
      if (price != null && Number(price) > 0) { await api('stock/edit', { method: 'POST', body: { shop_id: shop.id, item_id: it.item_id, price: Number(price) } }); done.push(`price ${price} rupees`); }
      setTab('stock'); setFocus({ name: it.name, at: Date.now() }); refresh();
      return done.length ? `${it.name}: set ${done.join(' and ')}` : `${it.name}: nothing to change`;
    },
  };

  if (!shop) return <div className="fixed inset-0 grid place-items-center bg-d-bg"><span className="h-8 w-8 animate-spin rounded-full border-[3px] border-pr border-t-transparent" /></div>;
  const pendingRes = home?.reservations?.filter((r) => r.status === 'pending').length || 0;
  const tabs = [['home', 'House', t('iv_home'), pendingRes], ['stock', 'LayoutGrid', t('iv_shelf')], ['khata', 'BookOpen', t('t_khata')], ['paper', 'Newspaper', t('pp_tab')]];

  return (
    <div className="dark-ui min-h-dvh bg-d-3 text-fg">
      <div className="relative mx-auto min-h-dvh max-w-md bg-d-bg">
        <header className="sticky top-0 z-30 flex items-center gap-3 bg-d-bg/90 px-4 pb-3 pt-[max(48px,calc(env(safe-area-inset-top)+40px))] backdrop-blur-xl">
          {/* tap your shop's name to see and change its details (like tapping a group name in WhatsApp) */}
          <button onClick={() => setSettings(true)} className="flex min-w-0 flex-1 items-center gap-3 text-left active:opacity-70">
            <span className="grid h-11 w-11 shrink-0 place-items-center rounded-[16px] bg-pr text-[18px] font-bold text-white">{(pick(shop.name, shop.name_kn) || 'S').trim()[0]}</span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-1 text-[18px] font-bold leading-tight"><span className="truncate">{pick(shop.name, shop.name_kn)}</span><Icon name="ChevronDown" size={16} className="shrink-0 text-fg-3" /></span>
              <span className="block truncate text-[12.5px] text-fg-3">{pick(shop.landmark, shop.landmark_kn) || shop.village}</span>
            </span>
          </button>
          {pending > 0 && <span className="rounded-full bg-d-2 px-2.5 py-1 text-[11.5px] font-medium text-fg-2">{t('queued_n', { n: pending })}</span>}
          <button onClick={() => setLang(lang === 'kn' ? 'en' : 'kn')} className="grid h-11 min-w-11 place-items-center rounded-full bg-d-1 px-3 text-[13px] font-bold text-fg shadow-e1">{lang === 'kn' ? 'EN' : 'ಕ'}</button>
        </header>

        <AnimatePresence mode="wait">
          <motion.div key={tab} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}>
            {tab === 'home' && <HomeNow shop={shop} version={version} empty={stockN === 0} onCalc={() => setCalc(true)} onBill={() => setFlow('chit')} onAdd={() => setAdding(true)} onSpeak={() => setFlow('voice')} />}
            {tab === 'stock' && <Shelf shop={shop} version={version} focus={focus} onAdd={(m) => setAdding(m || true)} onChanged={refresh} />}
            {tab === 'khata' && <KhataTab shop={shop} version={version} onChanged={refresh} />}
            {tab === 'paper' && <Paper shop={shop} onAdd={() => setAdding(true)} />}
          </motion.div>
        </AnimatePresence>

        {/* Material 3 navigation bar: icon + label always, active tab gets a pill indicator that slides */}
        <nav className="fixed inset-x-0 bottom-0 z-40 mx-auto max-w-md bg-d-1/95 pb-[env(safe-area-inset-bottom)] shadow-[0_-1px_0_rgba(17,19,24,.06)] backdrop-blur-xl">
          <div className="flex h-[76px]">
            {tabs.map((x) => (
              <button key={x[0]} onClick={() => setTab(x[0])} className={`relative flex flex-1 flex-col items-center justify-center gap-1 text-[12px] font-semibold transition ${tab === x[0] ? 'text-fg' : 'text-fg-3'}`}>
                <span className="relative grid h-8 w-16 place-items-center">
                  {tab === x[0] && <motion.span layoutId="navpill" className="absolute inset-0 rounded-full bg-pr-soft" transition={{ type: 'spring', stiffness: 420, damping: 32 }} />}
                  <Icon name={x[1]} size={22} strokeWidth={tab === x[0] ? 2.3 : 1.8} className={`relative ${tab === x[0] ? 'text-pr-ink' : ''}`} />
                  {x[3] ? <span className="absolute -right-0.5 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-hot px-1 text-[10px] font-bold text-white">{x[3]}</span> : null}
                </span>
                {x[2]}
              </button>
            ))}
          </div>
        </nav>

        <AddStock open={!!adding} startMode={adding === 'shelf' ? 'shelf' : 'item'} shop={shop} onClose={() => { setAdding(false); refresh(); }} onSaved={refresh} />
        <BillFlow open={!!flow} mode={flow} shop={shop} onClose={() => setFlow(null)} onDone={refresh} />
        <CalcBill open={calc} shop={shop} onClose={() => setCalc(false)} onDone={refresh} />
        <VoiceCall shop={shop} mode="helper" open={call} onClose={() => setCall(false)} tools={saathiTools} />

        {/* Setu Saathi: the same button on every screen, by the thumb, above the tabs */}
        {!call && !calc && !flow && !adding && (
          <motion.button initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} whileTap={{ scale: 0.92 }}
            onClick={() => setCall(true)} aria-label={t('saathi')}
            className="fixed bottom-[92px] right-[max(14px,calc(50%-210px))] z-40 flex flex-col items-center">
            <span className="relative grid h-[60px] w-[60px] place-items-center rounded-full bg-pr text-sky shadow-pr ring-4 ring-white">
              <span className="absolute inset-0 animate-[ping_2.6s_ease-out_infinite] rounded-full bg-sky/40" />
              <SaathiMark size={32} className="relative" />
            </span>
            <span className="relative -mt-2.5 rounded-full bg-sky px-2.5 py-0.5 text-[12.5px] font-bold text-pr shadow-e1 ring-2 ring-white">{t('saathi_short')}</span>
          </motion.button>
        )}
        <Settings open={settings} onClose={() => setSettings(false)} shop={shop} shops={allShops} onSaved={(s) => { setShop(s); refresh(); }} onSwitch={setSlug} />
        <Link href="/" className="fixed bottom-24 right-3 z-30 hidden rounded-full bg-d-1 px-3 py-2 text-[12px] font-semibold text-fg shadow-e2 lg:block">{t('i_am_customer')} →</Link>
      </div>
    </div>
  );
}
