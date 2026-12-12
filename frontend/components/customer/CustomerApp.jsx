'use client';
// Customer side (Ink + Neem, light). Home has no map: ask card (speak / photo / type), picture shelf of what is
// in stock around, the week's loop, shops by ring. A search hands over to the map: a wave spreads from your village,
// shops tick as it reaches them, green pins nearest-first, crosses on nearer shops that don't have it.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import SetuMap from '@/components/map/SetuMap';
import { ShopPin } from '@/components/map/ShopPin';
import { Icon, ItemIcon, ShopPic } from '@/components/ui/Icon';
import { Recorder } from '@/components/ui/Recorder';
import { Thinking } from '@/components/ui/Thinking';
import { useToast } from '@/components/ui/Toast';
import { useT } from '@/lib/i18n';
import { api, deviceId, deviceKey, dist, haversine, travel, vibrate } from '@/lib/client';
import { listen } from '@/lib/realtime';
import { pickImage } from '@/lib/media';
import { HOME, AREA_CENTER, QUICK, sellsCategory, CATEGORY } from '@/lib/places';
import { Panel } from './Panel';
import { SearchBar } from './SearchBar';
import { AnswerCard, ResultRow } from './ResultCard';
import { DirectionsCard, TurnBanner, useLiveNav, locateOnce } from './Directions';
import { ReserveModal, PlacePicker, Inbox } from './Sheets';
import { ShopSheet } from './ShopSheet';
import { Home } from './Home';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// map accents: WHITE = found (ocean night), RED = missing (slate), INK = text on them
const WHITE = '#0B1F3A', RED = '#7D8B9C', INK = '#FFFFFF';

function useWide() {
  const [wide, setWide] = useState(false);
  useLayoutEffect(() => {
    const f = () => setWide(window.innerWidth >= 1024);
    f(); window.addEventListener('resize', f);
    return () => window.removeEventListener('resize', f);
  }, []);
  return wide;
}

export default function CustomerApp() {
  const { t, pick, lang, setLang } = useT();
  const toast = useToast();
  const mapRef = useRef(null);
  const dev = useMemo(() => deviceId(), []);
  const wide = useWide();

  const [place, setPlace] = useState(HOME);
  const [shops, setShops] = useState([]);
  const [q, setQ] = useState('');
  const [phase, setPhase] = useState('idle');
  const [mapView, setMapView] = useState(false);
  const [res, setRes] = useState(null);
  const [selected, setSelected] = useState(null);
  const [route, setRoute] = useState(null);
  const [snap, setSnap] = useState('half');
  const [cover, setCover] = useState({ bottom: 0, left: 0 });
  const [heat, setHeat] = useState([]);
  const [items, setItems] = useState([]); // every catalogue item with how many shops around have it (home shelf)
  const [me, setMe] = useState(null);
  const [inbox, setInbox] = useState(false);
  const [placeOpen, setPlaceOpen] = useState(false);
  const [reserveFor, setReserveFor] = useState(null);
  const [shopFor, setShopFor] = useState(null); // { shop, item }
  const [rec, setRec] = useState(false);
  const [ai, setAi] = useState(null);
  const [asked, setAsked] = useState(null);
  const [arcs, setArcs] = useState(null);
  const [scan, setScan] = useState({ ids: [], n: 0 }); // shops nearest-first, and how many the search wave has reached
  const scanRef = useRef(null);
  const ownSearch = useRef({ item: null, at: 0 });

  // ---------------------------------------------------------------- boot
  useEffect(() => {
    try { const p = JSON.parse(localStorage.getItem('ss_place') || 'null'); if (p?.lat) setPlace(p); } catch {}
    api('heat?days=7').then(setHeat).catch(() => {});
  }, []);
  const loadMe = useCallback(() => api(`me?device=${encodeURIComponent(dev)}`).then((d) => { setMe(d); return d; }).catch(() => null), [dev]);
  useEffect(() => { loadMe(); }, [loadMe]);
  useEffect(() => {
    localStorage.setItem('ss_place', JSON.stringify(place));
    api(`shops?lat=${place.lat}&lng=${place.lng}&radius=15000`).then(setShops).catch(() => {});
    loadItems(place);
  }, [place]); // eslint-disable-line react-hooks/exhaustive-deps
  function loadItems(p) { return api(`nearby?lat=${p.lat}&lng=${p.lng}&radius=15000`).then(setItems).catch(() => {}); }

  // ---------------------------------------------------------------- live: searches nearby, stock changing, my own updates
  const stateRef = useRef({});
  stateRef.current = { shops, res, place, lang, me };
  useEffect(() => {
    let off = () => {}, refetch, reItems, reMe, dead = false;
    deviceKey().then((key) => {
      if (dead) return;
      off = listen('customer', [
        { table: 'ss_pulse', event: 'INSERT', filter: 'kind=eq.search' },
        { table: 'ss_pulse', event: 'INSERT', filter: 'kind=eq.stock' },
        ...(key ? [{ table: 'ss_pulse', event: 'INSERT', filter: `to_key=eq.${key}` }] : []),
      ], ({ table, row }) => {
        const S = stateRef.current;
        if (table === 'ss_pulse' && row.kind === 'search') {
          if (row.lat == null || !row.item_name) return;
          const mine = ownSearch.current.item === row.item_id && Date.now() - ownSearch.current.at < 8000;
          if (mine) return;
          const label = (S.lang === 'kn' ? row.item_name_kn : row.item_name) || row.item_name;
          mapRef.current?.pulse({ lat: row.lat, lng: row.lng, color: row.found ? WHITE : RED, ink: INK, label });
          setHeat((h) => [{ lat: row.lat, lng: row.lng, found: row.found, at: row.created_at, item: { name: row.item_name, name_kn: row.item_name_kn, icon: row.item_icon } }, ...h]);
        }
        if (table === 'ss_pulse' && row.kind === 'stock') {
          const s = S.shops.find((x) => x.id === row.shop_id);
          if (s) mapRef.current?.pulse({ lat: s.lat, lng: s.lng, color: WHITE });
          if (s) { clearTimeout(reItems); reItems = setTimeout(() => loadItems(stateRef.current.place), 1500); } // shelf counts follow stock
          if (S.me?.misses?.some((m) => m.item.id === row.item_id)) { clearTimeout(reMe); reMe = setTimeout(loadMe, 900); } // a thing I couldn't find just came in
          if (S.res?.item?.id === row.item_id) {
            clearTimeout(refetch);
            refetch = setTimeout(() => runRef.current({ itemId: row.item_id, silent: true }), 700);
          }
        }
        if (table === 'ss_pulse' && row.kind === 'note') {
          loadMe().then((d) => {
            const n = d?.notifications?.[0];
            if (!n) return;
            const item = pick(n.item?.name, n.item?.name_kn);
            toast({ title: n.kind === 'restocked' ? t('now_available', { item }) : n.title, body: pick(n.shop?.name, n.shop?.name_kn), icon: n.kind === 'restocked' ? 'PackageCheck' : 'Hand', ms: 7000, onClick: () => setInbox(true) });
          });
          const s = S.shops.find((x) => x.id === row.shop_id);
          if (s) {
            setArcs({ list: [{ from: [s.lng, s.lat], to: [S.place.lng, S.place.lat] }], colors: ['rgba(245,245,243,.2)', WHITE], k: Date.now() });
            mapRef.current?.pulse({ lat: s.lat, lng: s.lng, color: WHITE, ink: INK, label: '✓' });
          }
        }
        if (table === 'ss_pulse' && row.kind === 'resv') loadMe();
      });
    });
    return () => { dead = true; off(); clearTimeout(refetch); clearTimeout(reItems); };
  }, [dev, loadMe, toast]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------------------------------------------------------- search
  const run = useCallback(async ({ text, itemId, label, silent = false }) => {
    const P = stateRef.current.place;
    let wave = null;
    if (!silent) {
      if (label || text) setQ(label || text);
      setPhase('searching'); setRes(null); setRoute(null); setSelected(null); setAsked(null); setArcs(null); setSnap('half');
      // the search wave starts over your own village and reaches shops nearest-first: own village, next villages, town
      const order = [...stateRef.current.shops].sort((a, b) => a.distance_m - b.distance_m);
      setScan({ ids: order.map((s) => s.id), n: 0 });
      scanRef.current?.stop();
      mapRef.current?.flyTo({ lat: P.lat, lng: P.lng, zoom: 14, pitch: 40, duration: 900 });
      wave = mapRef.current?.scan(P, { dists: order.map((s) => s.distance_m), onPass: (n) => setScan((x) => (x.n === n ? x : { ...x, n })) }) || null;
      scanRef.current = wave;
    }
    const started = Date.now();
    try {
      const p = new URLSearchParams({ lat: P.lat, lng: P.lng, device: dev, ...(itemId ? { item: itemId } : { q: text }), ...(silent ? { log: '0' } : {}) });
      const r = await api(`search?${p}`);
      if (!silent) await sleep(Math.max(0, 1000 - (Date.now() - started)));
      if (!silent && scanRef.current !== wave) return; // a newer search, or back home
      if (!silent && r.item) ownSearch.current = { item: r.item.id, at: Date.now() };
      setRes(r);
      if (!r.item) { wave?.stop(); setPhase(r.matches?.length ? 'choose' : 'nomatch'); return; }
      if (!silent) setQ(stateRef.current.lang === 'kn' ? r.item.name_kn || r.item.name : r.item.name);
      if (r.shops.length) {
        if (wave) {
          // carry the wave out to the nearest shop that has it and stop there (the second one too, unless it is much farther)
          const d0 = r.shops[0].distance_m, d1 = r.shops[1]?.distance_m ?? d0;
          const R = Math.max(1100, d0 * 1.25, Math.min(d1 * 1.15, Math.max(d0 * 4, 2500)));
          await wave.reveal(R, Math.min(2300, Math.max(1200, 900 + Math.log2(R / 1000 + 1) * 420)));
          if (scanRef.current !== wave) return;
        }
        setPhase((ph) => (silent && ph === 'route' ? 'route' : 'results'));
      } else if (!silent) {
        // nobody has it: the wave goes all the way to the town, and every shop gets its cross
        const far = Math.max(3000, ...stateRef.current.shops.map((x) => x.distance_m));
        await wave?.reveal(Math.min(16000, far * 1.05), 2200);
        if (scanRef.current !== wave) return;
        setPhase('none');
      }
    } catch (e) {
      wave?.stop();
      if (!silent) { toast({ title: t('error'), body: e.message, tone: 'bad' }); setPhase('idle'); }
    }
  }, [dev, t, toast]);
  const runRef = useRef(run);
  runRef.current = run;

  function goHome() {
    scanRef.current?.stop(); scanRef.current = null;
    setQ(''); setPhase('idle'); setRes(null); setRoute(null); setSelected(null); setAsked(null); setArcs(null); setMapView(false); setSnap('half');
    loadMe();
    mapRef.current?.flyTo({ lat: place.lat, lng: place.lng, zoom: 13.2, pitch: 50, duration: 1200 });
  }
  function openMap() {
    setMapView(true); setPhase('idle'); setSnap('peek');
    setTimeout(() => mapRef.current?.flyTo({ lat: place.lat, lng: place.lng, zoom: 12.6, pitch: 50, duration: 1400 }), 120);
  }

  // ---------------------------------------------------------------- voice + photo search
  async function onVoice(url, text) {
    setRec(false);
    setAi({ kind: 'voice' });
    try {
      const r = await api('ai/find', { method: 'POST', body: text ? { text } : { audio: url } });
      setAi(null);
      if (r.heard) toast({ title: `${t('heard')}: “${r.heard}”`, icon: 'Mic', ms: 3000 });
      if (r.item) run({ itemId: r.item.id, label: pick(r.item.name, r.item.name_kn) }); else if (r.query) run({ text: r.query });
      else setPhase('nomatch');
    } catch (e) { setAi(null); toast({ title: t('error'), body: e.message, tone: 'bad' }); }
  }
  async function onPhoto() {
    let image;
    try { image = await pickImage(); } catch { return; }
    setAi({ kind: 'photo', image });
    try {
      const r = await api('ai/find', { method: 'POST', body: { image } });
      setAi(null);
      if (r.item) run({ itemId: r.item.id, label: pick(r.item.name, r.item.name_kn) }); else if (r.query) run({ text: r.query });
      else setPhase('nomatch');
    } catch (e) { setAi(null); toast({ title: t('error'), body: e.message, tone: 'bad' }); }
  }

  // ---------------------------------------------------------------- directions
  const routeKey = useRef(null);
  useEffect(() => { if (!route) { routeKey.current = null; mapRef.current?.routeMarks?.([]); } }, [route]);

  // Tap "directions": the route comes from where you really are (GPS; the saved place if Location is off).
  // The map flies into the shop (it rises in 3D, so you know what to look for), holds a moment, then flies back
  // out to you and the live directions start: next turn at the top, the map turning with you.
  const reroute = useRef(null);
  const nav = useLiveNav({ route, mapRef, lang, t, pick, onReroute: (p) => reroute.current?.(p) });
  const navRef = useRef(nav);
  navRef.current = nav;

  async function fetchRoute(from, r) {
    const mode = haversine(from, r) < 2500 ? 'foot' : 'car';
    return api(`route?from=${from.lat},${from.lng}&to=${r.lat},${r.lng}&mode=${mode}`);
  }
  reroute.current = async (p) => {
    const cur = route;
    if (!cur?.shop) return;
    toast({ title: t('nv_off'), icon: 'Route' });
    try { const d = await fetchRoute(p, cur.shop); if (routeKey.current === cur.key) setRoute({ ...d, shop: cur.shop, key: cur.key, from: 'gps' }); } catch {}
  };

  async function goTo(r) {
    setShopFor(null);
    navRef.current.stop();
    const key = `${r.shop_id}:${Date.now()}`;
    routeKey.current = key;
    setRoute({ shop: r, key, loading: true, steps: [], distance: 1, duration: 60 });
    setSelected(r.shop_id);
    setPhase('route'); setSnap('peek');
    // 1) fly into the shop at once (it rises in 3D, so you know what to look for) while GPS and the route load,
    // 2) hold a moment, 3) fly back out to you, the road drawn between, and start guiding
    let landed;
    const atShop = new Promise((ok) => { landed = ok; });
    mapRef.current?.showShop({ id: r.shop_id, lat: r.lat, lng: r.lng }, { direct: true, onDone: () => landed() });
    setTimeout(() => landed(), 6000); // never wait for ever on a slow phone
    try {
      // where am I really? (a far-away fix, say a phone outside the area, falls back to the saved place)
      const gps = await locateOnce(4500);
      const useGps = gps && haversine(gps, r) < 60000;
      const from = useGps ? gps : place;
      const d = await fetchRoute(from, r);
      if (routeKey.current !== key) return;
      const full = { ...d, shop: r, key, from: useGps ? 'gps' : 'saved' };
      await atShop;
      await new Promise((ok) => setTimeout(ok, 1600));
      if (routeKey.current !== key) return;
      setRoute(full);
      mapRef.current?.routeMarks(d.landmarks || []);
      mapRef.current?.overview(d.geometry.coordinates);
      if (useGps) setTimeout(() => { if (routeKey.current === key) navRef.current.start(gps); }, 1400);
    } catch (e) {
      if (routeKey.current === key) { setRoute(null); setPhase(item && resultShops.length ? 'results' : 'idle'); }
      toast({ title: t('error'), body: e.message, tone: 'bad' });
    }
  }
  function endRoute() {
    nav.stop(); mapRef.current?.flat?.();
    setRoute(null); mapRef.current?.routeMarks([]);
    if (item && resultShops.length) { setPhase('results'); setSnap('half'); mapRef.current?.fit([place, ...resultShops.slice(0, 4)]); }
    else { setPhase('idle'); setSnap('peek'); }
  }

  // ---------------------------------------------------------------- ask nearby shops
  async function askShops() {
    try {
      const r = await api('ask', { method: 'POST', body: { item_id: res.item.id, lat: place.lat, lng: place.lng, device: dev } });
      const targets = r.shops.filter((s) => sellsCategory(s.category, res.item.category));
      setAsked({ ...r, targets });
      setPhase('asked');
      setArcs({ list: targets.map((s) => ({ from: [place.lng, place.lat], to: [s.lng, s.lat] })), colors: ['rgba(245,245,243,.2)', WHITE], k: Date.now() });
      mapRef.current?.fit([place, ...targets], { maxZoom: 13.5 });
      loadMe();
    } catch (e) { toast({ title: t('error'), body: e.message, tone: 'bad' }); }
  }

  // from "Your asks" on the home: tell the shops around about one thing you couldn't find
  async function askFor(it) {
    try {
      const r = await api('ask', { method: 'POST', body: { item_id: it.id, lat: place.lat, lng: place.lng, device: dev } });
      const all = r.shops || [];
      const n = (it.category ? all.filter((s) => sellsCategory(s.category, it.category)) : all).length || all.length;
      toast({ title: t('ya_asked', { n }), body: t('ya_tell'), icon: 'BellRing' });
      vibrate(15);
      await loadMe();
    } catch (e) { toast({ title: t('error'), body: e.message, tone: 'bad' }); }
  }

  // ---------------------------------------------------------------- GPS
  function locateGps() {
    setPlaceOpen(false);
    navigator.geolocation?.getCurrentPosition((pos) => {
      const { latitude: lat, longitude: lng } = pos.coords;
      if (haversine({ lat, lng }, AREA_CENTER) > 25000) { toast({ title: t('gps_far'), icon: 'MapPin' }); setPlace(HOME); return; }
      setPlace({ id: 'gps', name: 'My location', name_kn: 'ನನ್ನ ಸ್ಥಳ', lat, lng });
      mapRef.current?.flyTo({ lat, lng, zoom: 14, duration: 1400 });
    }, () => toast({ title: t('gps_far'), icon: 'MapPin' }), { enableHighAccuracy: true, timeout: 8000 });
  }

  // ---------------------------------------------------------------- derived
  const item = res?.item;
  const homeOn = phase === 'idle' && !mapView;
  const resultShops = useMemo(() => (phase === 'results' || phase === 'route') && res?.shops ? res.shops : [], [phase, res]);
  const nearestHas = resultShops[0]?.distance_m ?? Infinity;
  const skipped = useMemo(() => item ? shops.filter((s) => sellsCategory(s.category, item.category) && s.distance_m < nearestHas && !resultShops.some((r) => r.shop_id === s.id)) : [], [shops, item, nearestHas, resultShops]);

  const pins = useMemo(() => {
    const live = phase === 'results' || phase === 'route' || phase === 'searching';
    const found = live && res?.item ? res.shops : [];
    const has = new Map(found.map((r, i) => [r.shop_id, { r, i }]));
    const nearest = found[0]?.distance_m ?? Infinity;
    const passed = phase === 'searching' ? new Set(scan.ids.slice(0, scan.n)) : null; // reached by the search wave
    const askedSet = new Set((asked?.targets || []).map((s) => s.id));
    return shops.map((s) => {
      let pin = { state: 'idle' };
      if (live) {
        if (passed && !passed.has(s.id)) pin = { state: 'wait' };
        else if (!res?.item) pin = { state: phase === 'searching' ? 'checked' : 'idle' };
        else {
          const h = has.get(s.id);
          const rel = sellsCategory(s.category, res.item.category);
          if (h) pin = { state: 'has', rank: h.i, dist: dist(h.r.distance_m, t) };
          else if (rel && found.length && s.distance_m < nearest) pin = { state: 'skip' };
          else pin = { state: rel ? 'none' : 'dim' };
          if (phase === 'route' && route?.shop?.shop_id !== s.id && pin.state === 'has') pin = { state: 'none' };
        }
      } else if ((phase === 'none' || phase === 'asked') && item) {
        pin = { state: askedSet.has(s.id) ? 'asked' : sellsCategory(s.category, item.category) ? 'none' : 'dim' };
      }
      return { ...s, pin, z: pin.state === 'has' ? 40 - pin.rank : pin.state === 'dim' || pin.state === 'wait' ? 0 : 1 };
    });
  }, [shops, res, phase, item, asked, route, t, scan]);

  const trending = useMemo(() => {
    const m = new Map();
    for (const h of heat) {
      const k = h.item?.name; if (!k) continue;
      const v = m.get(k) || { name: k, name_kn: h.item.name_kn, icon: h.item.icon, n: 0, miss: 0 };
      v.n++; if (!h.found) v.miss++; m.set(k, v);
    }
    return [...m.values()].sort((a, b) => b.n - a.n).slice(0, 5);
  }, [heat]);

  const padding = useMemo(() => ({ top: wide ? 40 : 90, bottom: cover.bottom, left: cover.left, right: 0 }), [cover.bottom, cover.left, wide]);
  const unread = me?.notifications?.filter((n) => !n.read).length || 0;
  const placeName = pick(place.name, place.name_kn);
  const groups = useMemo(() => {
    const g = [[], [], []];
    resultShops.forEach((r, i) => { if (i) g[r.distance_m < 1500 ? 0 : r.distance_m < 6000 ? 1 : 2].push({ r, i }); });
    return g;
  }, [resultShops]);

  // ---------------------------------------------------------------- pieces
  const topBar = (
    <div className="flex items-center gap-2.5">
      <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-pr font-serifkn text-[15px] font-black text-white">ಸೇ</div>
      <button onClick={() => setPlaceOpen(true)} className="min-w-0 flex-1 text-left">
        <div className="text-[11px] text-fg-3">{t('you_are_at')}</div>
        <div className="flex items-center gap-1 text-[16px] font-semibold leading-tight"><span className="truncate">{placeName}</span><Icon name="ChevronDown" size={15} className="shrink-0 text-fg-3" /></div>
      </button>
      <button onClick={() => setLang(lang === 'kn' ? 'en' : 'kn')} className="h-10 rounded-full bg-d-2 px-3.5 text-[13px] font-semibold">{lang === 'kn' ? 'EN' : 'ಕ'}</button>
      <button onClick={() => { setInbox(true); if (unread) api('me', { method: 'POST', body: { device: dev } }).then(loadMe); }} aria-label={t('inbox')} className="relative grid h-10 w-10 place-items-center rounded-full bg-d-2">
        <Icon name="Bell" size={18} />
        {unread > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-hot px-1 text-[10.5px] font-bold text-white">{unread}</span>}
      </button>
    </div>
  );
  const searchBar = (
    <SearchBar value={q} onChange={setQ} onSubmit={(v) => v.trim() && run({ text: v.trim() })} onVoice={() => setRec(true)} onPhoto={onPhoto}
      busy={phase === 'searching'} onClear={() => setQ('')} onBack={goHome} />
  );
  const home = (
    <Home place={place} shops={shops} items={items} heat={heat} trending={trending} me={me}
      onSearch={(text, label) => run({ text, label })} onItem={(it) => run({ itemId: it.id, label: pick(it.name, it.name_kn) })}
      onVoice={() => setRec(true)} onPhoto={onPhoto} onAsk={askFor}
      onShop={(s, it) => setShopFor({ shop: s, item: it })} onGo={(s) => goTo({ ...s, shop_id: s.shop_id || s.id })} onMap={openMap} />
  );

  const header = (() => {
    if (phase === 'searching') {
      const total = scan.ids.length, n = Math.min(scan.n, total);
      const reached = new Set(scan.ids.slice(0, n));
      const hit = res?.item ? res.shops.find((r) => reached.has(r.shop_id)) : null;
      return (
        <div className="px-5 pb-3 pt-1">
          <div className="flex items-center gap-3">
            <span className={`relative grid h-11 w-11 shrink-0 place-items-center rounded-full transition-colors duration-300 ${hit ? 'bg-ok text-white' : 'bg-d-2 text-fg'}`}>
              {!hit && <span className="absolute inset-0 animate-ping2 rounded-full border border-ok/50" />}
              <Icon name={hit ? 'Check' : 'Search'} size={20} strokeWidth={hit ? 3 : 2.2} />
            </span>
            <div className="min-w-0 flex-1">
              <div className="truncate text-[17px] font-semibold">{q}</div>
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={hit ? `h${hit.shop_id}` : 'scan'} initial={{ opacity: 0, y: 4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.18 }}
                  className={`truncate text-[13px] ${hit ? 'font-semibold text-ok' : 'text-fg-3'}`}>
                  {hit ? t('cu_scan_found', { shop: pick(hit.name, hit.name_kn) }) : t('cu_scan', { n, total })}
                </motion.div>
              </AnimatePresence>
            </div>
            <div className="num shrink-0 text-[13px] font-semibold text-fg-2">{n}<span className="text-fg-3">/{total}</span></div>
          </div>
          <div className="mt-3 h-[3px] overflow-hidden rounded-full bg-d-2">
            <div className="h-full rounded-full bg-pr transition-[width] duration-300 ease-out" style={{ width: `${total ? (n / total) * 100 : 0}%` }} />
          </div>
        </div>
      );
    }
    if ((phase === 'results' || phase === 'none' || phase === 'asked') && item) return (
      <div className="flex items-center gap-3 px-5 pb-3 pt-1">
        <div className={`grid h-14 w-14 shrink-0 place-items-center rounded-2xl ${resultShops.length ? 'bg-d-2 text-fg' : 'bg-hot-soft text-hot'}`}><ItemIcon icon={item.icon} size={46} /></div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-[19px] font-semibold leading-tight">{pick(item.name, item.name_kn)}</div>
          <div className={`mt-0.5 text-[13px] ${resultShops.length ? 'text-fg-2' : 'text-hot'}`}>
            {resultShops.length ? (resultShops.length === 1 ? t('found_1') : t('found_n', { n: resultShops.length })) : t('not_found_title')}
            {res?.request?.asks ? <span className="text-fg-3"> · {t('others_asked', { n: res.request.asks })}</span> : null}
          </div>
        </div>
      </div>
    );
    if (phase === 'choose' || phase === 'nomatch') return (
      <div className="px-5 pb-3 pt-1 text-[18px] font-semibold">{t(phase === 'choose' ? 'did_you_mean' : 'cu_nomatch_title')}</div>
    );
    if (phase === 'route') return null; // the route card is the header
    return (
      <div className="flex items-center justify-between px-5 pb-3 pt-1">
        <div className="text-[18px] font-semibold">{t('cu_shops')}</div>
        <div className="flex items-center gap-1.5 text-[13px] text-fg-3"><span className="livedot h-1.5 w-1.5 rounded-full bg-fg-2" />{shops.length}</div>
      </div>
    );
  })();

  const body = (() => {
    if (phase === 'searching') {
      // every shop, nearest first, ticked the moment the search wave reaches it
      const byId = new Map(shops.map((s) => [s.id, s]));
      const hasIds = new Set((res?.item ? res.shops : []).map((r) => r.shop_id));
      return (
        <div className="flex flex-col px-4 pb-6">
          {scan.ids.slice(0, 14).map((id, i) => {
            const s = byId.get(id);
            if (!s) return null;
            const st = i >= scan.n ? 'wait' : !res?.item ? 'checked' : hasIds.has(id) ? 'has' : sellsCategory(s.category, res.item.category) ? 'no' : 'na';
            return (
              <div key={id} className={`flex items-center gap-3 border-b border-black/[.05] py-2.5 transition-opacity duration-300 last:border-0 ${st === 'wait' ? 'opacity-60' : st === 'na' ? 'opacity-40' : ''}`}>
                <ScanMark st={st} />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14.5px] font-medium">{pick(s.name, s.name_kn)}</div>
                  <div className="truncate text-[12px] text-fg-3">{pick(s.landmark, s.landmark_kn) || s.village}</div>
                </div>
                <div className="shrink-0 text-right">
                  <div className={`text-[12.5px] font-semibold ${st === 'has' ? 'text-ok' : 'text-fg-3'}`}>{t(`scan_${st}`)}</div>
                  <div className="num text-[11.5px] text-fg-3">{dist(s.distance_m, t)}</div>
                </div>
              </div>
            );
          })}
        </div>
      );
    }
    if (phase === 'route' && route) {
      const r = route.shop;
      const rank = resultShops.findIndex((x) => x.shop_id === r.shop_id);
      return (
        <div className="px-4 pb-6">
          <DirectionsCard route={route} place={place} nav={nav} onBack={endRoute} onEnd={endRoute}
            onStart={() => { mapRef.current?.flat?.(); nav.start(); }} />
          {item && rank >= 0 && !nav.on && !route.loading && (
            <div className="mt-3"><ResultRow r={r} rank={rank} item={item} onGo={() => goTo(r)} onShop={() => setShopFor({ shop: r, item })} /></div>
          )}
        </div>
      );
    }
    if (phase === 'results') {
      const titles = [t('ring_own'), t('ring_next'), t('ring_town')];
      const first = resultShops[0];
      const more = groups.some((g) => g.length);
      return (
        <div className="flex flex-col gap-3 px-4 pb-8">
          <div id={`res-${first.shop_id}`}>
            <AnswerCard r={first} item={item} skipped={skipped} onGo={() => goTo(first)} onKeep={() => setReserveFor(first)} onShop={() => setShopFor({ shop: first, item })} />
          </div>
          {more && <div className="mt-2 text-[13px] font-semibold text-fg-2">{t('others_have')}</div>}
          {groups.map((g, gi) => g.length ? (
            <div key={gi} className="flex flex-col gap-2">
              <div className="flex items-center gap-3 text-[11px] font-semibold uppercase tracking-[.08em] text-fg-3">{titles[gi]}<span className="h-px flex-1 bg-black/[.06]" /></div>
              {g.map(({ r, i }) => (
                <div key={r.shop_id} id={`res-${r.shop_id}`}>
                  <ResultRow r={r} rank={i} item={item} selected={selected === r.shop_id} delay={0.3 + i * 0.06}
                    onSelect={() => setSelected(r.shop_id)} onGo={() => goTo(r)} onShop={() => setShopFor({ shop: r, item })} />
                </div>
              ))}
            </div>
          ) : null)}
          {res?.likely?.length > 0 && <Likely list={res.likely} item={item} onGo={(x) => goTo({ ...x, shop_id: x.id })} />}
          <div className="mt-1 flex items-center justify-center gap-1.5 text-[12px] text-fg-3"><span className="livedot h-1.5 w-1.5 rounded-full bg-ok" />{t('cu_loop')}</div>
        </div>
      );
    }
    if (phase === 'none' || phase === 'asked') {
      const relevant = shops.filter((s) => sellsCategory(s.category, item.category)).length;
      return (
        <div className="px-4 pb-8">
          {phase === 'none' && res?.likely?.length > 0 && <div className="mb-4">{res?.likely?.length > 0 && <Likely list={res.likely} item={item} onGo={(x) => goTo({ ...x, shop_id: x.id })} />}</div>}
          <AnimatePresence mode="wait">
            {phase === 'none' ? (
              <motion.div key="none" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}
                className="overflow-hidden rounded-[28px] bg-d-1 ring-1 ring-black/[.06] shadow-e2">
                <div className="flex items-start gap-3 p-5">
                  <span className="grid h-10 w-10 shrink-0 place-items-center rounded-full bg-hot-soft text-hot"><Icon name="SearchX" size={19} /></span>
                  <div className="text-[15px] leading-relaxed text-fg-2">{t('nf_checked', { n: relevant || shops.length })}</div>
                </div>
                <div className="border-t border-black/[.05] bg-d-bg px-5 py-4">
                  <div className="text-[12px] font-semibold uppercase tracking-[.08em] text-fg-3">{t('nf_how')}</div>
                  <ol className="mt-3 flex flex-col gap-3">
                    {[['Megaphone', t('nf_s1', { n: relevant || shops.length })], ['Newspaper', t('nf_s2', { n: (res?.request?.asks || 0) + 1 })], ['BellRing', t('nf_s3')]].map(([ic, tx], i) => (
                      <motion.li key={i} initial={{ opacity: 0, x: -6 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + i * 0.1 }} className="flex items-center gap-3">
                        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-d-1 text-fg ring-1 ring-black/[.06]"><Icon name={ic} size={16} /></span>
                        <span className="text-[14px] leading-snug text-fg">{tx}</span>
                      </motion.li>
                    ))}
                  </ol>
                  <motion.button whileTap={{ scale: 0.97 }} onClick={askShops} className="dbtn-white mt-4 h-14 w-full text-[17px]"><Icon name="Megaphone" size={20} />{t('ask_btn')}</motion.button>
                </div>
              </motion.div>
            ) : (
              <motion.div key="asked" initial={{ opacity: 0, scale: 0.96 }} animate={{ opacity: 1, scale: 1 }} className="dcard p-5 text-center">
                <motion.div initial={{ scale: 0 }} animate={{ scale: 1 }} transition={{ type: 'spring', delay: 0.2 }} className="mx-auto grid h-16 w-16 place-items-center rounded-full bg-pr-soft text-pr-ink"><Icon name="BellRing" size={28} /></motion.div>
                <div className="mt-3 text-[19px] font-semibold">{t('asked_title')}</div>
                <div className="mx-auto mt-1.5 max-w-xs text-[14.5px] leading-relaxed text-fg-2">{t('asked_body', { n: asked.asks, s: asked.targets.length })}</div>
                <div className="mt-4 flex flex-wrap justify-center gap-1.5">
                  {asked.targets.slice(0, 6).map((s, i) => (
                    <motion.span key={s.id} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.8 + i * 0.12 }} className="rounded-full bg-d-2 px-3 py-1 text-[12.5px]">{pick(s.name, s.name_kn)}</motion.span>
                  ))}
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      );
    }
    if (phase === 'choose') return (
      <div className="flex flex-col gap-2 px-4 pb-8">
        {res.matches.map((m) => (
          <button key={m.id} onClick={() => run({ itemId: m.id, label: pick(m.name, m.name_kn) })} className="flex items-center gap-3 rounded-[20px] bg-d-1 p-3.5 text-left ring-1 ring-black/[.06]">
            <div className="grid h-12 w-12 place-items-center rounded-xl bg-d-2 text-fg-2"><ItemIcon icon={m.icon} id={m.id} size={40} /></div>
            <div className="flex-1 font-medium">{pick(m.name, m.name_kn)}</div><Icon name="ChevronRight" size={18} className="text-fg-3" />
          </button>
        ))}
      </div>
    );
    if (phase === 'nomatch') return (
      <div className="px-4 pb-8">
        <div className="text-[15px] leading-relaxed text-fg-2">{t('no_match')}</div>
        <div className="mt-4 flex flex-wrap gap-2">
          {QUICK.slice(0, 6).map((c) => (
            <button key={c.q} onClick={() => run({ text: c.q, label: pick(c.en, c.kn) })} className="flex h-11 items-center gap-1.5 rounded-full bg-d-1 pl-1.5 pr-4 text-[14px] font-medium ring-1 ring-black/[.06]">
              <span className="grid h-8 w-8 place-items-center rounded-full bg-d-2"><ItemIcon id={c.id} size={28} /></span>{pick(c.en, c.kn)}
            </button>
          ))}
        </div>
        <button onClick={() => setRec(true)} className="dbtn-white mt-5 h-14 w-full text-[16px]"><Icon name="Mic" size={19} />{t('cu_speak')}</button>
      </div>
    );
    // map view of all shops around
    return (
      <div className="px-4 pb-8">
        {shops.map((s) => (
          <button key={s.id} onClick={() => setShopFor({ shop: s })} className="flex w-full items-center gap-3 border-b border-black/[.05] py-3 text-left last:border-0">
            <div className="min-w-0 flex-1">
              <div className="truncate text-[15px] font-medium">{pick(s.name, s.name_kn)}</div>
              <div className="truncate text-[12.5px] text-fg-3">{pick(s.landmark, s.landmark_kn) || s.village}</div>
            </div>
            <div className="num shrink-0 text-[13.5px] text-fg-2">{dist(s.distance_m, t)}</div>
          </button>
        ))}
      </div>
    );
  })();

  return (
    <main className="dark-ui fixed inset-0 overflow-hidden bg-d-bg text-fg">
      <SetuMap ref={mapRef} center={place} me={nav.on && nav.pos ? { ...nav.pos, heading: nav.heading } : place} theme="day" lang={lang} intro padding={padding}
        shops={pins} selectedId={selected} flyToSelected={phase !== 'route'} onShopClick={(id) => {
          setSelected(id);
          if (phase === 'results') { setSnap('half'); setTimeout(() => document.getElementById(`res-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 300); }
          else { const s = shops.find((x) => x.id === id); if (s) setShopFor({ shop: s, item: phase === 'none' || phase === 'asked' ? null : item }); }
        }}
        renderPin={(s, sel) => <ShopPin shop={s} selected={sel} pick={pick} />}
        rings={phase === 'searching' || phase === 'results' || phase === 'none' || phase === 'asked'} ringLabels={[t('map_ring_own'), t('map_ring_next')]}
        route={route?.geometry || null} arcs={arcs} />
      <TurnBanner nav={nav} />

      {/* phones: home covers the map until a search or "see on the map" */}
      <AnimatePresence>
        {!wide && homeOn && (
          <motion.div key="home" className="absolute inset-0 z-30 overflow-y-auto overscroll-contain bg-d-bg no-scrollbar"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, transition: { duration: 0.35 } }}>
            <div className="mx-auto max-w-[560px]">
              <div className="sticky top-0 z-10 bg-sky-light px-4 pb-3 pt-[max(12px,env(safe-area-inset-top))]">{topBar}</div>
              {home}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* phones: map mode */}
      {!wide && !homeOn && !nav.on && (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-20 p-3 pt-[max(12px,env(safe-area-inset-top))]">
          <div className="pointer-events-auto mx-auto max-w-[560px]">{searchBar}</div>
        </div>
      )}
      {(!homeOn || wide) && !nav.on && (
        <button aria-label={t('you_are_at')} onClick={() => mapRef.current?.flyTo({ lat: place.lat, lng: place.lng, zoom: 14, pitch: 50, duration: 1200 })}
          className="absolute right-3 top-[84px] z-20 grid h-11 w-11 place-items-center rounded-full bg-d-1 text-fg ring-1 ring-black/[.08] shadow-[0_8px_24px_rgba(17,19,24,.14)] lg:top-4">
          <Icon name="LocateFixed" size={19} />
        </button>
      )}

      {(wide || !homeOn) && (
        <Panel snap={snap} onSnap={setSnap} onCover={setCover} header={homeOn ? null : header} peekH={phase === 'route' ? 322 : 168}
          wideTop={<div className="flex flex-col gap-3 p-4 pb-2">{topBar}{!homeOn && searchBar}</div>}>
          {homeOn ? home : body}
        </Panel>
      )}

      <Recorder open={rec} onDone={onVoice} onText={(text) => onVoice(null, text)} onCancel={() => setRec(false)} autoStop
        onPick={(e) => { setRec(false); run(e.id ? { itemId: e.id, label: e.label } : { text: e.label }); }}
        onType={() => { setRec(false); setTimeout(() => document.querySelector('input[data-ask]')?.focus(), 250); }}
        examples={QUICK.slice(0, 3).map((c) => ({ slug: c.id, id: c.id, label: pick(c.en, c.kn) }))} />
      <AnimatePresence>
        {ai && (
          <motion.div className="fixed inset-0 z-[80] grid place-items-center bg-fg" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <Thinking image={ai.image} dark steps={ai.kind === 'photo'
              ? [pick('Looking at the photo', 'ಫೋಟೋ ನೋಡುತ್ತಿದೆ'), pick('Finding the item', 'ಸಾಮಾನು ಗುರುತಿಸುತ್ತಿದೆ'), t('looking')]
              : [t('understanding'), pick('Finding the item', 'ಸಾಮಾನು ಗುರುತಿಸುತ್ತಿದೆ'), t('looking')]} />
          </motion.div>
        )}
      </AnimatePresence>
      <ShopSheet open={!!shopFor} onClose={() => setShopFor(null)} shop={shopFor?.shop} item={shopFor?.item}
        onGo={(s) => goTo({ ...s, shop_id: s.shop_id || s.id })} />
      <ReserveModal open={!!reserveFor} onClose={() => setReserveFor(null)} shop={reserveFor} item={item}
        onDone={() => { setReserveFor(null); toast({ title: t('reserve_sent'), icon: 'Send' }); loadMe(); }} />
      <PlacePicker open={placeOpen} onClose={() => setPlaceOpen(false)} current={place} onGps={locateGps}
        onPick={(p) => { setPlaceOpen(false); setPlace(p); goHomeAt(p); }} />
      <Inbox open={inbox} onClose={() => setInbox(false)} data={me}
        onShowShop={(s) => { setInbox(false); setShopFor({ shop: s }); }} />
    </main>
  );

  function goHomeAt(p) {
    setPhase('idle'); setRes(null); setRoute(null); setSelected(null); setAsked(null); setQ('');
    mapRef.current?.flyTo({ lat: p.lat, lng: p.lng, zoom: 13.4, pitch: 50, duration: 1600 });
  }
}

/** The tick beside each shop while the search wave passes: waiting ring, spinner, ✓ has it, ✗ not there, – doesn't sell it. */
function ScanMark({ st }) {
  if (st === 'wait') return <span className="h-7 w-7 shrink-0 rounded-full border-2 border-dashed border-d-4" />;
  if (st === 'checked') return <span className="h-7 w-7 shrink-0 animate-spin rounded-full border-2 border-d-3 border-t-fg-2" />;
  const cls = st === 'has' ? 'bg-ok text-white' : st === 'no' ? 'bg-d-3 text-fg-3' : 'bg-d-2 text-fg-3';
  return (
    <motion.span key={st} initial={{ scale: 0.3, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: 'spring', damping: 12, stiffness: 320 }}
      className={`grid h-7 w-7 shrink-0 place-items-center rounded-full ${cls}`}>
      <Icon name={st === 'has' ? 'Check' : st === 'no' ? 'X' : 'Minus'} size={14} strokeWidth={3} />
    </motion.span>
  );
}

/** Shops of the kind that usually keep this item but have not put their stock on Setu Santhe yet. Honest label, still useful. */
function Likely({ list, item, onGo }) {
  const { t, pick } = useT();
  return (
    <div className="mt-2">
      <div className="text-[15px] font-bold">{t('lk_title')}</div>
      <div className="mt-0.5 text-[12.5px] text-fg-3">{t('lk_sub', { item: pick(item.name, item.name_kn) })}</div>
      <div className="mt-2.5 overflow-hidden rounded-[20px] bg-d-1 ring-1 ring-black/[.06]">
        {list.map((x) => {
          const cat = CATEGORY[x.category] || CATEGORY.general;
          return (
            <div key={x.id} className="flex items-center gap-3 border-t border-black/[.05] p-3 first:border-0">
              <span className="grid h-12 w-12 shrink-0 place-items-center overflow-hidden rounded-xl bg-d-2"><ShopPic id={x.id} icon={cat.icon} size={48} /></span>
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[15px] font-semibold leading-tight">{pick(x.name, x.name_kn)}</span>
                <span className="mt-0.5 block truncate text-[12.5px] text-fg-3">{x.distance_m < 1000 ? `${x.distance_m} m` : `${(x.distance_m / 1000).toFixed(1)} km`} · {t('lk_unsure')}</span>
              </span>
              <button onClick={() => onGo(x)} className="flex h-11 shrink-0 items-center gap-1.5 rounded-full bg-pr px-4 text-[14px] font-bold text-white active:scale-95"><Icon name="Navigation" size={16} />{t('lk_go')}</button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
