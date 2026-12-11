'use client';
// Setu Sante map engine: custom-themed vector map with 3D buildings, terrain relief, radar search,
// light pillars at shops that have the item, animated road routes, demand heat + 3D hex columns,
// live pulses for every search/sale, and arcs that show requests travelling to shops.
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import maplibregl from 'maplibre-gl';
import { STYLE_URL, applyTheme, PALETTE } from './theme';
import { createShop3D, loadKit } from './Shop3D';
import { createLabels, LABEL_CSS } from './Labels';
import { LANDMARK_ICON } from './landmarkIcons';

const landmarkSvg = (k) => `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${LANDMARK_ICON[k] || LANDMARK_ICON.place}</svg>`;
import { circle, fc, polygon, line, point, arc, along, hexbin, metersPerPixel, easeOut, easeInOut } from './geo';

const DEM = { type: 'raster-dem', tiles: ['https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png'], encoding: 'terrarium', tileSize: 256, maxzoom: 14, attribution: 'Terrain: Mapzen/AWS' };
const RINGS = [1500, 6000]; // your village / nearby villages, the same bands as the result list
const EMPTY = fc();
const SPOT_R = 230; // metres around the chosen shop that rise into 3D

const SetuMap = forwardRef(function SetuMap(
  { center, me, theme = 'day', shops = [], renderPin, selectedId, onShopClick, pillars = [], rings = false, heat = null,
    hex = null, route = null, arcs = null, padding = { top: 0, bottom: 0, left: 0, right: 0 }, intro = false, initialZoom = 13.2, ringLabels = [], flyToSelected = true,
    onReady, interactive = true, className = '', lang = 'kn' },
  ref,
) {
  const box = useRef(null);
  const mapRef = useRef(null);
  const [ready, setReady] = useState(false);
  const pinsRef = useRef(new Map()); // id -> { marker, el }
  const [pinEls, setPinEls] = useState([]); // [{id, el}]
  const meMarker = useRef(null);
  const anim = useRef({});
  const pillarState = useRef({ list: [], t0: 0 });
  const shop3d = useRef(null);
  const labels = useRef(null);
  const marks = useRef([]);
  const padRef = useRef(padding); // the padding the sheet will settle at (camera moves use it, not a half-eased value)
  const flyRef = useRef(flyToSelected);
  flyRef.current = flyToSelected;
  // camera code runs in timers and map events long after a render, so it reads these instead of props
  const shopsRef = useRef(shops);
  shopsRef.current = shops;
  const selRef = useRef(selectedId);
  selRef.current = selectedId;

  // ------------------------------------------------------------------ init
  useEffect(() => {
    let map, dead = false;
    (async () => {
      let style;
      try { style = await (await fetch(STYLE_URL)).json(); } catch { style = STYLE_URL; }
      if (dead) return;
      const playIntro = intro && typeof window !== 'undefined' && !sessionStorage.getItem('ss_intro');
      map = new maplibregl.Map({
        container: box.current,
        style,
        center: playIntro ? [77.6, 14.6] : [center.lng, center.lat],
        zoom: playIntro ? 5.2 : initialZoom,
        pitch: playIntro ? 0 : 50,
        bearing: playIntro ? 0 : -14,
        maxPitch: 75,
        attributionControl: { compact: true },
        interactive,
        fadeDuration: 150,
      });
      mapRef.current = map;
      if (process.env.NODE_ENV !== 'production') window.__ssmap = map;
      map.on('load', () => {
        if (dead) return;
        addLayers(map);
        shop3d.current = createShop3D();
        map.addLayer(shop3d.current.layer);
        setTimeout(loadKit, 2500); // village models load in the background
        map.setLight({ anchor: 'map', position: [1.4, 215, 35], intensity: 0.38, color: '#FFFFFF' });
        applyTheme(map, theme); // also sets the sky and haze seen when the map tilts
        // Kannada place names and landmarks (temple, school, bus stand...) as real text, kept clear of shop pins
        labels.current = createLabels(map, { lang: langRef.current, avoid: pinBoxes });
        // keep the map credits folded behind the (i) button so they don't sit across the map
        box.current?.querySelector('.maplibregl-ctrl-attrib')?.classList.remove('maplibregl-compact-show');
        setReady(true);
        onReady?.(map);
        if (playIntro) {
          sessionStorage.setItem('ss_intro', '1');
          setTimeout(() => map.flyTo({ center: [center.lng, center.lat], zoom: initialZoom, pitch: 52, bearing: -18, duration: 4200, curve: 1.6, essential: true }), 350);
        }
      });
      map.on('zoomend', () => drawPillars(map, 1));
    })();
    return () => { dead = true; Object.values(anim.current).forEach((a) => cancelAnimationFrame(a)); labels.current?.remove(); map?.remove(); mapRef.current = null; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function addLayers(map) {
    const firstSymbol = map.getStyle().layers.find((l) => l.type === 'symbol')?.id;
    for (const s of ['ss-spot', 'ss-heat', 'ss-rings', 'ss-wave', 'ss-route', 'ss-arcs', 'ss-hex', 'ss-pillars'])
      map.addSource(s, { type: 'geojson', data: EMPTY, ...(s === 'ss-route' || s === 'ss-arcs' ? { lineMetrics: true } : {}) });
    map.addSource('ss-dem', DEM);
    map.addSource('ss-dem-3d', DEM);
    const before = map.getLayer('waterway') ? 'waterway' : firstSymbol;
    // colour: fields, grass and woods from OSM in soft greens, under everything else
    const under = map.getLayer('park') ? 'park' : 'water';
    // colours come from the palette in theme.js (applyTheme)
    map.addLayer({ id: 'ss-landcover', type: 'fill', source: 'openmaptiles', 'source-layer': 'landcover', paint: {
      'fill-opacity': ['interpolate', ['linear'], ['zoom'], 8, 0.6, 13, 1] } }, under);
    map.addLayer({ id: 'ss-landuse', type: 'fill', source: 'openmaptiles', 'source-layer': 'landuse', filter: ['match', ['get', 'class'], ['farmland', 'orchard', 'meadow', 'grass', 'village_green', 'allotments', 'cemetery'], true, false], paint: {} }, under);
    // lakes (kere) get a crisp shoreline so they read as water, not as a blue patch
    if (map.getLayer('water')) map.addLayer({ id: 'ss-water-line', type: 'line', source: 'openmaptiles', 'source-layer': 'water', paint: {
      'line-width': ['interpolate', ['linear'], ['zoom'], 10, 0.6, 15, 1.6], 'line-opacity': 0.9 } }, map.getStyle().layers[map.getStyle().layers.findIndex((l) => l.id === 'water') + 1]?.id);
    // hills around Tumakuru: warm, stronger relief lit from the north-west
    map.addLayer({ id: 'ss-hillshade', type: 'hillshade', source: 'ss-dem', paint: { 'hillshade-exaggeration': 0.55, 'hillshade-illumination-direction': 315 } }, before);
    map.addLayer({ id: 'ss-heat', type: 'heatmap', source: 'ss-heat', maxzoom: 17, paint: {
      'heatmap-weight': ['get', 'w'], 'heatmap-intensity': ['interpolate', ['linear'], ['zoom'], 10, 0.8, 15, 2.2],
      'heatmap-radius': ['interpolate', ['linear'], ['zoom'], 10, 18, 13, 38, 16, 70], 'heatmap-opacity': 0.85 } }, firstSymbol);
    // buildings stay flat footprints everywhere; only the few around the chosen shop rise into 3D (ss-spot)
    // town buildings: flat footprints with a small offset edge, like cut paper laid on the map
    map.addLayer({ id: 'ss-footprint-shadow', type: 'fill', source: 'openmaptiles', 'source-layer': 'building', minzoom: 14, paint: {
      'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 15, 0.9], 'fill-translate': [1.2, 1.6], 'fill-translate-anchor': 'viewport' } }, firstSymbol);
    map.addLayer({ id: 'ss-footprints', type: 'fill', source: 'openmaptiles', 'source-layer': 'building', minzoom: 14, paint: {
      'fill-opacity': ['interpolate', ['linear'], ['zoom'], 14, 0, 15, 1] } }, firstSymbol);
    map.addLayer({ id: 'ss-buildings', type: 'fill-extrusion', source: 'ss-spot', paint: {
      'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-base': 0, 'fill-extrusion-opacity': 0.96, 'fill-extrusion-vertical-gradient': true } }, firstSymbol);
    // search wave: a soft disk with a crisp front that grows out over the villages
    map.addLayer({ id: 'ss-wave', type: 'fill', source: 'ss-wave', paint: { 'fill-color': '#3D7CB8', 'fill-opacity': ['get', 'o'] } }, firstSymbol);
    map.addLayer({ id: 'ss-wave-line', type: 'line', source: 'ss-wave', paint: { 'line-color': '#3D7CB8', 'line-width': ['get', 'w'], 'line-opacity': ['get', 'lo'], 'line-blur': ['get', 'b'] } }, firstSymbol);
    map.addLayer({ id: 'ss-rings', type: 'line', source: 'ss-rings', paint: { 'line-width': 1.4, 'line-dasharray': [2, 3], 'line-opacity': 0.55 } });
    map.addLayer({ id: 'ss-route-casing', type: 'line', source: 'ss-route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-color': '#ffffff', 'line-width': 10, 'line-opacity': 0 } });
    map.addLayer({ id: 'ss-route', type: 'line', source: 'ss-route', layout: { 'line-cap': 'round', 'line-join': 'round' }, paint: { 'line-width': 6, 'line-gradient': grad(0) } });
    map.addLayer({ id: 'ss-arcs', type: 'line', source: 'ss-arcs', layout: { 'line-cap': 'round' }, paint: { 'line-width': 2.5, 'line-gradient': grad(0, 'rgba(154,197,230,.35)', '#0B1F3A') } });
    map.addLayer({ id: 'ss-hex', type: 'fill-extrusion', source: 'ss-hex', paint: {
      'fill-extrusion-color': ['interpolate', ['linear'], ['get', 'ratio'], 0, '#B4CCE0', 0.5, '#6FA3D2', 1, '#0B1F3A'],
      'fill-extrusion-height': ['*', ['get', 'h'], 1], 'fill-extrusion-opacity': 0.82, 'fill-extrusion-vertical-gradient': true } });
    map.addLayer({ id: 'ss-pillar-glow', type: 'fill-extrusion', source: 'ss-pillars', filter: ['==', ['get', 'kind'], 'glow'], paint: {
      'fill-extrusion-color': ['get', 'color'], 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-opacity': 0.22 } });
    map.addLayer({ id: 'ss-pillars', type: 'fill-extrusion', source: 'ss-pillars', filter: ['==', ['get', 'kind'], 'core'], paint: {
      'fill-extrusion-color': ['get', 'color'], 'fill-extrusion-height': ['get', 'h'], 'fill-extrusion-opacity': 0.92, 'fill-extrusion-vertical-gradient': true } });
  }

  // ------------------------------------------------------------------ theme
  useEffect(() => { const m = mapRef.current; if (ready && m) applyTheme(m, theme); }, [theme, ready]);
  const langRef = useRef(lang);
  langRef.current = lang;
  useEffect(() => { labels.current?.setLang(lang); }, [lang]);

  // screen boxes of shop pins and the "me" dot, so place labels never sit under them
  /** Route landmark chips that would overlap an earlier one shrink to just their icon. */
  function declutterMarks() {
    const kept = [];
    for (const mk of marks.current || []) {
      const chip = mk.getElement().firstElementChild;
      if (!chip) continue;
      chip.classList.remove('ss-rmark-min');
      const r = chip.getBoundingClientRect();
      const hit = kept.some((k) => r.left < k.right + 4 && r.right > k.left - 4 && r.top < k.bottom + 4 && r.bottom > k.top - 4);
      if (hit) chip.classList.add('ss-rmark-min');
      kept.push(chip.getBoundingClientRect());
    }
  }

  function pinBoxes() {
    const cont = box.current;
    if (!cont) return [];
    const o = cont.getBoundingClientRect(), out = [];
    const add = (el) => { const r = el.getBoundingClientRect(); if (r.width) out.push([r.left - o.left - 6, r.top - o.top - 6, r.right - o.left + 6, r.bottom - o.top + 6]); };
    for (const p of pinsRef.current.values()) add(p.el.firstElementChild || p.el);
    if (meMarker.current) add(meMarker.current.getElement());
    for (const mk of marks.current || []) add(mk.getElement());
    return out;
  }

  // ------------------------------------------------------------------ padding (sheet / side panel)
  useEffect(() => {
    const m = mapRef.current;
    padRef.current = padding;
    if (ready && m) m.easeTo({ padding, duration: 400 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, padding.bottom, padding.left, padding.top, padding.right]);

  // ------------------------------------------------------------------ me
  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m || !me) return;
    const arrow = meMarker.current?.getElement().querySelector('[data-arrow]');
    if (arrow) { arrow.style.opacity = me.heading == null ? '0' : '1'; arrow.style.transform = `rotate(${(me.heading || 0) - m.getBearing()}deg)`; }
    if (!meMarker.current) {
      const el = document.createElement('div');
      el.innerHTML = `<div style="position:relative;width:22px;height:22px">
        <span style="position:absolute;inset:-14px;border-radius:999px;background:rgba(22,21,19,.10);animation:ping2 2.2s cubic-bezier(0,0,.2,1) infinite"></span>
        <span data-arrow style="position:absolute;inset:-16px;opacity:0;transition:transform .4s"><svg viewBox="0 0 54 54" width="54" height="54"><path d="M27 2 L36 18 L18 18 Z" fill="#0B1F3A"/></svg></span>
        <span style="position:absolute;inset:0;border-radius:999px;background:#0B1F3A;border:4px solid #FFFFFF;box-shadow:0 2px 8px rgba(22,21,19,.3)"></span></div>`;
      meMarker.current = new maplibregl.Marker({ element: el }).setLngLat([me.lng, me.lat]).addTo(m);
    } else meMarker.current.setLngLat([me.lng, me.lat]);
  }, [ready, me?.lat, me?.lng, me?.heading]);

  // ------------------------------------------------------------------ shop pins (React portals inside maplibre markers)
  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    const want = new Set(shops.map((s) => s.id));
    for (const [id, p] of pinsRef.current) if (!want.has(id)) { p.marker.remove(); pinsRef.current.delete(id); }
    for (const s of shops) {
      let p = pinsRef.current.get(s.id);
      if (!p) {
        const el = document.createElement('div');
        el.style.cursor = 'pointer';
        el.addEventListener('click', (e) => {
          e.stopPropagation();
          // the same shop again: fly back down to it (the camera may have been moved away since)
          if (s.id === selRef.current && flyRef.current) { const cur = shopsRef.current.find((x) => x.id === s.id); if (cur) focusShop(cur); }
          onClickRef.current?.(s.id);
        });
        const marker = new maplibregl.Marker({ element: el, anchor: 'bottom' }).setLngLat([s.lng, s.lat]).addTo(m);
        p = { marker, el };
        pinsRef.current.set(s.id, p);
      } else p.marker.setLngLat([s.lng, s.lat]);
      p.el.style.zIndex = s.id === selectedId ? 50 : s.z ?? 1;
    }
    setPinEls([...pinsRef.current.entries()].map(([id, p]) => ({ id, el: p.el })));
    labels.current?.refresh();
  }, [ready, shops, selectedId]);
  const onClickRef = useRef(onShopClick);
  onClickRef.current = onShopClick;

  // ------------------------------------------------------------------ little 3D shops (chosen shop + nearest that have it)
  const arrived = useRef(null); // the chosen shop's model appears only once the camera has landed on it
  function syncModels() {
    const m = mapRef.current;
    if (!m || !shop3d.current) return;
    const all = shopsRef.current, selId = selRef.current;
    const sel = all.find((s) => s.id === selId && arrived.current === s.id);
    const near = (s) => Math.hypot((s.lng - sel.lng) * 111320 * Math.cos((sel.lat * Math.PI) / 180), (s.lat - sel.lat) * 110540) < 220;
    const list = !sel ? [] : all.filter((s) => s.id === sel.id || (s.pin?.state === 'has' && near(s)))
      .map((s) => ({ id: s.id, lat: s.lat, lng: s.lng, title: s.name_kn || s.name, sub: s.name_kn ? s.name : '', has: s.pin?.state === 'has', main: s.id === selId }));
    shop3d.current.set(list, m.getBearing());
    liftPins();
  }
  useEffect(() => { if (ready) syncModels(); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, [ready, shops, selectedId]);

  // labels of 3D shops float above the roof instead of sitting inside the model
  function liftPins() {
    const m = mapRef.current;
    if (!m || !shop3d.current) return;
    const mpp = metersPerPixel(m.getCenter().lat, m.getZoom()) / 2; // MapLibre zoom uses 512 px tiles
    const k = Math.sin((m.getPitch() * Math.PI) / 180);
    for (const [id, p] of pinsRef.current) {
      const hgt = shop3d.current.heightOf(id);
      p.marker.setOffset([0, hgt ? -Math.min(300, (hgt / mpp) * k + 14) : 0]);
      p.el.dataset.lift = hgt ? '1' : '';
    }
  }
  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    m.on('zoom', liftPins); m.on('pitch', liftPins);
    return () => { m.off('zoom', liftPins); m.off('pitch', liftPins); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready]);

  // ------------------------------------------------------------------ the chosen shop in 3D
  // The village and the shop model rise once the camera has landed close to the shop. Every way of choosing a shop
  // (tapping a pin or a result, "take me there", tapping the same shop again) goes through focusShop(): it flies the
  // camera down to the shop and raises the 3D when THAT flight ends, so the 3D never depends on where some other camera
  // move happened to stop (a long route used to end zoomed out and flat, and the shop never rose).
  const focus = useRef({ token: 0, off: null, timer: null });
  function stopFocus() {
    const f = focus.current;
    f.token += 1; f.off?.(); f.off = null; clearTimeout(f.timer);
  }
  // the real buildings around the chosen shop rise from the ground, nearest first; villages get generated houses too
  function raiseAt(s) {
    const m = mapRef.current;
    if (!m || !m.getSource('ss-spot')) return;
    cancelAnimationFrame(anim.current.spot);
    const seen = new Set(), list = [], roads = [];
    const c = [s.lng, s.lat], cos = Math.cos((s.lat * Math.PI) / 180);
    const dist = (x, y) => Math.hypot((x - c[0]) * 111320 * cos, (y - c[1]) * 110540);
    for (const f of m.querySourceFeatures('openmaptiles', { sourceLayer: 'building' })) {
      if (f.geometry.type !== 'Polygon' && f.geometry.type !== 'MultiPolygon') continue;
      const ring = f.geometry.type === 'Polygon' ? f.geometry.coordinates[0] : f.geometry.coordinates[0][0];
      let x = 0, y = 0; for (const q of ring) { x += q[0]; y += q[1]; } x /= ring.length; y /= ring.length;
      const d = dist(x, y);
      if (d > SPOT_R || d < 6) continue; // d < 6: the shop's own footprint, the model stands there instead
      const key = `${x.toFixed(6)},${y.toFixed(6)}`;
      if (seen.has(key)) continue; seen.add(key);
      list.push({ f: { type: 'Feature', geometry: f.geometry, properties: {} }, d, h: Math.max(5, (f.properties.render_height || 6) * 1.25), ring });
    }
    for (const f of m.querySourceFeatures('openmaptiles', { sourceLayer: 'transportation' })) {
      const g = f.geometry;
      const lines = g.type === 'LineString' ? [g.coordinates] : g.type === 'MultiLineString' ? g.coordinates : [];
      for (const l of lines) if (l.some(([x, y]) => dist(x, y) < 260)) roads.push(l);
    }
    const others = shopsRef.current.filter((x) => x.id !== s.id && x.pin?.state === 'has' && dist(x.lng, x.lat) < 230).map((x) => [x.lng, x.lat]);
    shop3d.current?.setVillage({ lat: s.lat, lng: s.lng }, roads, list.map((b) => b.ring), m.getBearing(), others);
    const t0 = performance.now();
    const step = (now) => {
      const e = (now - t0) / 1000;
      m.getSource('ss-spot').setData(fc(list.map((b) => {
        const local = easeOut(Math.max(0, Math.min(1, (e - (b.d / SPOT_R) * 0.7) / 0.55)));
        // the far edge stays lower so the 3D patch melts into the flat map
        return { ...b.f, properties: { h: b.h * local * (1 - Math.pow(b.d / SPOT_R, 3) * 0.6) } };
      })));
      if (e < 1.4) anim.current.spot = requestAnimationFrame(step);
    };
    anim.current.spot = requestAnimationFrame(step);
  }
  /** Fly down to a shop and raise it in 3D. With a route: first the whole way (tilted), then down to the shop,
   *  looking along the last stretch of road so the shop is seen the way you will walk up to it. */
  function focusShop(s, { coords = null, direct = false, onDone = null } = {}) {
    const m = mapRef.current;
    if (!m || !s) return;
    stopFocus();
    const token = focus.current.token;
    const live = () => focus.current.token === token;
    cancelAnimationFrame(anim.current.spot);
    m.getSource('ss-spot')?.setData(EMPTY);
    shop3d.current?.setVillage(null);
    arrived.current = null; syncModels();
    m.stop(); m.setPadding(padRef.current);
    const bearing = coords?.length > 1 ? approachBearing(coords) : m.getBearing() - 18;
    let landed = false;
    const land = () => {
      if (landed || !live()) return;
      landed = true;
      // wait for the close-up tiles (roads, buildings) so the village stands on the real roads
      let done = false;
      const go = () => {
        if (done || !live()) return;
        done = true; raiseAt(s);
        focus.current.timer = setTimeout(() => { if (live()) { arrived.current = s.id; syncModels(); onDone?.(); } }, 380);
      };
      if (m.areTilesLoaded()) go(); else { m.once('idle', go); setTimeout(go, 1100); }
    };
    // land on our own flight's end, and also when a finger stopped the flight half way (it used to stay flat for ever)
    let flying = false;
    const onEnd = (e) => { if (e.ssFocus === token || flying) land(); };
    m.on('moveend', onEnd);
    focus.current.off = () => m.off('moveend', onEnd);
    const flyIn = () => {
      if (!live()) return;
      m.setPadding(padRef.current);
      flying = true;
      m.flyTo({ center: [s.lng, s.lat], zoom: 18, pitch: 60, bearing, duration: 1500, curve: 1.42, essential: true }, { ssFocus: token });
    };
    if (coords?.length > 1 && !direct) {
      const b = new maplibregl.LngLatBounds();
      coords.forEach((q) => b.extend(q));
      m.fitBounds(b, { padding: { top: 110, bottom: 50, left: 50, right: 50 }, maxZoom: 16.5, pitch: 40, bearing, duration: 900, essential: true });
      focus.current.timer = setTimeout(flyIn, 1100);
    } else flyIn();
  }
  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    const s = shops.find((x) => x.id === selectedId);
    if (!s) {
      stopFocus(); cancelAnimationFrame(anim.current.spot);
      m.getSource('ss-spot').setData(EMPTY); shop3d.current?.setVillage(null);
      arrived.current = null; syncModels();
      return;
    }
    // with a route on screen the route view drives the camera (showShop with the route) instead
    if (flyRef.current) focusShop(s);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, selectedId]);

  // ------------------------------------------------------------------ rings around me
  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m || !me) return;
    const c = [me.lng, me.lat];
    m.getSource('ss-rings').setData(rings ? fc(RINGS.map((r) => line(circle(c, r, 96)))) : EMPTY);
    // ring names ("your village", "nearby villages") as HTML so Kannada shapes properly; they sit on the ring, due north
    const mk = rings ? RINGS.map((r, i) => {
      if (!ringLabels[i]) return null;
      const el = document.createElement('div');
      el.className = 'ss-ring-tag';
      el.textContent = ringLabels[i];
      return new maplibregl.Marker({ element: el }).setLngLat(circle(c, r, 4)[0]).addTo(m);
    }) : [];
    return () => mk.forEach((x) => x?.remove());
  }, [ready, rings, me?.lat, me?.lng, ringLabels.join('|')]);

  // ------------------------------------------------------------------ heat
  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    m.getSource('ss-heat').setData(heat ? fc(heat.map((p) => point([p.lng, p.lat], { w: p.found ? 0.35 : 1 }))) : EMPTY);
  }, [ready, heat]);

  // ------------------------------------------------------------------ hex columns (demand radar)
  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    cancelAnimationFrame(anim.current.hex);
    if (!hex) { m.getSource('ss-hex').setData(EMPTY); return; }
    const cells = hexbin(hex.points, hex.center, hex.size || 300);
    const max = Math.max(1, ...cells.map((c) => c.properties.n));
    const t0 = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - t0) / 1400);
      m.getSource('ss-hex').setData(fc(cells.map((c, i) => {
        const local = easeOut(Math.max(0, Math.min(1, t * 1.6 - (i / cells.length) * 0.6)));
        return { ...c, properties: { ...c.properties, h: 60 + (c.properties.n / max) * (hex.height || 1400) * local } };
      })));
      if (t < 1) anim.current.hex = requestAnimationFrame(step);
    };
    anim.current.hex = requestAnimationFrame(step);
  }, [ready, hex]);

  // ------------------------------------------------------------------ light pillars
  function pillarFeatures(map, list, progress) {
    const z = map.getZoom();
    const feats = [];
    for (const p of list) {
      const mpp = metersPerPixel(p.lat, z);
      const local = easeOut(Math.max(0, Math.min(1, (progress - (p.delay || 0)) / 0.6)));
      if (local <= 0) continue;
      const h = p.height * local;
      feats.push(polygon(circle([p.lng, p.lat], mpp * 13, 20), { kind: 'glow', color: p.color, h: h * 0.82 }));
      feats.push(polygon(circle([p.lng, p.lat], mpp * 5.5, 20), { kind: 'core', color: p.color, h }));
    }
    return fc(feats);
  }
  function drawPillars(map, progress) {
    if (!map.getSource('ss-pillars')) return;
    map.getSource('ss-pillars').setData(pillarFeatures(map, pillarState.current.list, progress));
  }
  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    cancelAnimationFrame(anim.current.pillars);
    pillarState.current.list = pillars;
    const maxDelay = Math.max(0, ...pillars.map((p) => p.delay || 0));
    const total = (maxDelay + 0.6) * 1000 + 200;
    const t0 = performance.now();
    const step = (now) => {
      const prog = (now - t0) / 1000;
      drawPillars(m, prog);
      if (now - t0 < total) anim.current.pillars = requestAnimationFrame(step);
    };
    anim.current.pillars = requestAnimationFrame(step);
  }, [ready, pillars]);

  // ------------------------------------------------------------------ route (animated draw + moving head)
  const headRef = useRef(null);
  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    cancelAnimationFrame(anim.current.route);
    headRef.current?.remove(); headRef.current = null;
    if (!route) {
      m.getSource('ss-route').setData(EMPTY);
      m.setPaintProperty('ss-route-casing', 'line-opacity', 0);
      return;
    }
    const coords = route.coordinates;
    m.getSource('ss-route').setData(fc([line(coords)]));
    m.setPaintProperty('ss-route-casing', 'line-opacity', theme === 'night' ? 0.12 : 0.9);
    const el = document.createElement('div');
    el.innerHTML = '<div style="width:16px;height:16px;border-radius:99px;background:#0B1F3A;border:4px solid #FFFFFF;box-shadow:0 2px 8px rgba(11,31,58,.4)"></div>';
    headRef.current = new maplibregl.Marker({ element: el }).setLngLat(coords[0]).addTo(m);
    const t0 = performance.now(), dur = Math.min(2600, 900 + coords.length * 6);
    const step = (now) => {
      const t = easeInOut(Math.min(1, (now - t0) / dur));
      m.setPaintProperty('ss-route', 'line-gradient', grad(t));
      headRef.current?.setLngLat(along(coords, t));
      if (t < 1) anim.current.route = requestAnimationFrame(step);
    };
    anim.current.route = requestAnimationFrame(step);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, route]);

  // ------------------------------------------------------------------ arcs (request travelling to shops / shop answering)
  useEffect(() => {
    const m = mapRef.current;
    if (!ready || !m) return;
    cancelAnimationFrame(anim.current.arcs);
    if (!arcs?.list?.length) { m.getSource('ss-arcs').setData(EMPTY); return; }
    m.getSource('ss-arcs').setData(fc(arcs.list.map((a) => line(arc(a.from, a.to, a.bend ?? 0.2)))));
    const [c1, c2] = arcs.colors || ['rgba(154,197,230,.35)', '#0B1F3A'];
    const t0 = performance.now();
    const step = (now) => {
      const e = (now - t0) / 1000;
      const t = easeInOut(Math.min(1, e / 1.4));
      m.setPaintProperty('ss-arcs', 'line-gradient', grad(t, c1, c2));
      m.setPaintProperty('ss-arcs', 'line-opacity', e < 4 ? 1 : Math.max(0, 1 - (e - 4) / 1.2));
      if (e < 5.3) anim.current.arcs = requestAnimationFrame(step);
      else m.getSource('ss-arcs').setData(EMPTY);
    };
    anim.current.arcs = requestAnimationFrame(step);
  }, [ready, arcs]);

  // ------------------------------------------------------------------ imperative API
  useImperativeHandle(ref, () => ({
    map: () => mapRef.current,
    /** The chosen shop in 3D. With { route } (GeoJSON LineString): the whole way first, then down to the shop. */
    showShop(shop, { route: r = null, direct = false, onDone = null } = {}) { focusShop(shop, { coords: r?.coordinates || null, direct, onDone }); },
    /** Drop the 3D village and shop (back to a plain map). */
    flat() {
      const m = mapRef.current; if (!m) return;
      stopFocus(); cancelAnimationFrame(anim.current.spot);
      m.getSource('ss-spot')?.setData(EMPTY); shop3d.current?.setVillage(null);
      arrived.current = null; syncModels();
    },
    /** Walking or riding: keep me in the lower part of the screen, map turned the way I'm going. */
    follow({ lat, lng, heading = null, zoom = 17.3 }) {
      const m = mapRef.current; if (!m) return;
      stopFocus();
      m.easeTo({ center: [lng, lat], zoom, pitch: 55, bearing: heading ?? m.getBearing(), padding: { ...padRef.current, top: Math.round(m.getContainer().clientHeight * 0.35) }, duration: 900, essential: true });
    },
    /** Back out to the whole route (tilted); the shop stays standing. */
    overview(coords) {
      const m = mapRef.current;
      if (!m || !coords?.length) return;
      stopFocus(); m.stop(); m.setPadding(padRef.current);
      const b = new maplibregl.LngLatBounds();
      coords.forEach((q) => b.extend(q));
      m.fitBounds(b, { padding: { top: 110, bottom: 50, left: 50, right: 50 }, maxZoom: 16.5, pitch: 35, bearing: coords.length > 1 ? approachBearing(coords) : m.getBearing(), duration: 800, essential: true });
    },
    flyTo({ lat, lng, zoom, pitch, bearing, duration = 1600 }) {
      stopFocus();
      if (mapRef.current) { mapRef.current.stop(); mapRef.current.setPadding(padRef.current); }
      mapRef.current?.flyTo({ center: [lng, lat], zoom: zoom ?? mapRef.current.getZoom(), pitch: pitch ?? mapRef.current.getPitch(), bearing: bearing ?? mapRef.current.getBearing(), duration, curve: 1.4, essential: true });
    },
    fit(points, { maxZoom = 15, duration = 1500, extra = 60, pitch } = {}) {
      const m = mapRef.current;
      if (!m || !points.length) return;
      stopFocus();
      m.stop();
      m.setPadding(padRef.current);
      const b = new maplibregl.LngLatBounds();
      points.forEach((p) => b.extend([p.lng, p.lat]));
      m.fitBounds(b, { padding: { top: extra + 40, bottom: extra, left: extra, right: extra }, maxZoom, duration, pitch: pitch ?? (m.getPitch() > 20 ? 48 : 0), bearing: pitch === 0 ? 0 : m.getBearing() });
    },
    /**
     * Search wave. It starts over your own village and creeps outward while the answer is fetched; reveal(R, ms)
     * then carries it out to radius R (metres) while the camera pulls back to show that whole circle.
     * onPass(k) fires each time the front reaches the k-th nearest shop (dists = shop distances in metres).
     * Returns { reveal(R, ms) → Promise (resolves when the front arrives), stop() }.
     */
    scan(c, { dists = [], onPass } = {}) {
      const m = mapRef.current;
      if (!m || !m.getSource('ss-wave')) return null;
      cancelAnimationFrame(anim.current.scan);
      const ctr = [c.lng, c.lat], sorted = [...dists].sort((a, b) => a - b), t0 = performance.now();
      let k = 0, r = 0, rev = null, endAt = 0, alive = true;
      const draw = (rad, fade) => {
        const ring = circle(ctr, Math.max(15, rad), 128);
        m.getSource('ss-wave').setData(fc([
          polygon(ring, { o: 0.075 * fade, lo: 0.95 * fade, w: 2.4, b: 0 }),
          line(circle(ctr, Math.max(10, rad * 0.86), 128), { o: 0, lo: 0.22 * fade, w: 7, b: 6 }),
        ]));
      };
      const step = (now) => {
        if (!alive) return;
        let fade = 1;
        if (!rev) r = 1350 * (1 - Math.exp(-(now - t0) / 700)); // creeping over the home village
        else {
          const t = Math.min(1, (now - rev.t0) / rev.ms);
          r = rev.from + (rev.R - rev.from) * (1 - Math.pow(1 - t, 3));
          if (t >= 1 && !endAt) { endAt = now; rev.done(); }
          if (endAt) fade = Math.max(0, 1 - (now - endAt) / 700);
        }
        while (k < sorted.length && sorted[k] <= r) { k++; onPass?.(k); }
        draw(r, fade);
        if (fade > 0) anim.current.scan = requestAnimationFrame(step);
        else m.getSource('ss-wave').setData(EMPTY);
      };
      anim.current.scan = requestAnimationFrame(step);
      return {
        reveal(R, ms = 1600) {
          return new Promise((done) => {
            if (!alive) return done();
            rev = { t0: performance.now(), ms, from: r, R: Math.max(R, r + 50), done };
            const ring = circle(ctr, R * 1.04, 16), b = new maplibregl.LngLatBounds();
            ring.forEach((q) => b.extend(q));
            m.fitBounds(b, { padding: 24, duration: ms * 1.1, pitch: 38, bearing: m.getBearing(), easing: easeInOut, essential: true });
          });
        },
        stop() { alive = false; cancelAnimationFrame(anim.current.scan); rev?.done(); m.getSource('ss-wave')?.setData(EMPTY); },
      };
    },
    /** Short-lived ripple at a place: every live search / sale / restock shows up like this. */
    /** Small ink markers on the landmarks the route passes, matching the steps in the route card. [] clears them. */
    routeMarks(list = []) {
      const m = mapRef.current;
      (marks.current || []).forEach((mk) => mk.remove());
      marks.current = [];
      if (m) m.off('moveend', declutterMarks);
      if (!m) return;
      list.forEach((l, i) => {
        if (!l.ll) return;
        // maplibre positions the outer element with a transform, so the pop-in animation runs on an inner one
        const el = document.createElement('div');
        el.innerHTML = `<div class="ss-rmark" style="animation-delay:${0.15 + i * 0.12}s"><span class="ss-rmark-ic">${landmarkSvg(l.kind)}</span><span class="ss-rmark-t"></span></div>`;
        el.querySelector('.ss-rmark-t').textContent = lang === 'kn' ? l.name_kn : l.name;
        marks.current.push(new maplibregl.Marker({ element: el, anchor: 'left', offset: [-13, 0] }).setLngLat(l.ll).addTo(m));
      });
      if (marks.current.length) { requestAnimationFrame(declutterMarks); m.on('moveend', declutterMarks); }
      labels.current?.refresh();
    },
    pulse({ lat, lng, color = '#0B1F3A', label, ink = '#FFFFFF' }) {
      const m = mapRef.current;
      if (!m) return;
      const el = document.createElement('div');
      el.style.pointerEvents = 'none';
      el.innerHTML = `<div style="position:relative;width:14px;height:14px">
        <span style="position:absolute;inset:-30px;border-radius:999px;border:2px solid ${color};animation:ssRipple 2.2s ease-out forwards"></span>
        <span style="position:absolute;inset:-30px;border-radius:999px;border:2px solid ${color};animation:ssRipple 2.2s .45s ease-out forwards;opacity:0"></span>
        <span style="position:absolute;inset:0;border-radius:999px;background:${color};animation:ssDot 3.2s ease forwards"></span>
        ${label ? `<span style="position:absolute;left:50%;bottom:22px;transform:translateX(-50%);white-space:nowrap;font:600 12px var(--font-kn),var(--font-inter),sans-serif;color:${ink};background:${color};padding:3px 9px;border-radius:99px;box-shadow:0 4px 14px rgba(17,19,24,.14);animation:ssLabel 3.2s ease forwards">${label.replace(/</g, '&lt;')}</span>` : ''}
      </div>`;
      const mk = new maplibregl.Marker({ element: el }).setLngLat([lng, lat]).addTo(m);
      setTimeout(() => mk.remove(), 3300);
    },
    setTerrain(on) {
      const m = mapRef.current;
      if (!m) return;
      m.setTerrain(on ? { source: 'ss-dem-3d', exaggeration: 1.8 } : null);
      m.easeTo({ pitch: on ? 62 : 48, duration: 900 });
    },
    resetNorth() { mapRef.current?.easeTo({ bearing: 0, pitch: 0, duration: 700 }); },
  }), []);

  return (
    <div className={`absolute inset-0 isolate ${className}`} style={{ background: PALETTE.day.bg }}>
      <div ref={box} className="absolute inset-0" />
      {renderPin && pinEls.map(({ id, el }) => {
        const s = shops.find((x) => x.id === id);
        return s ? createPortal(renderPin(s, s.id === selectedId), el, id) : null;
      })}
      <style>{`
        @keyframes ssRipple { 0% { transform: scale(.2); opacity: .9 } 100% { transform: scale(1.6); opacity: 0 } }
        @keyframes ssDot { 0% { transform: scale(0) } 12% { transform: scale(1.3) } 22% { transform: scale(1) } 85% { opacity: 1 } 100% { opacity: 0; transform: scale(.6) } }
        @keyframes ssLabel { 0% { opacity: 0; transform: translate(-50%, 6px) } 12% { opacity: 1; transform: translate(-50%, 0) } 80% { opacity: 1 } 100% { opacity: 0; transform: translate(-50%, -8px) } }
        [data-lift="1"] > div > div:last-child { display: none }
        [data-lift="1"] .pin-name { display: none }
        .ss-pin-ripple { transform: translate(-50%, -50%) scale(.3); opacity: 0; animation: ssPinRipple 1.1s ease-out forwards }
        @keyframes ssPinRipple { 0% { transform: translate(-50%, -50%) scale(.3); opacity: .9 } 100% { transform: translate(-50%, -50%) scale(1.7); opacity: 0 } }
        .ss-ring-tag { pointer-events: none; transform-origin: center; white-space: nowrap; font: 600 11px var(--font-kn), var(--font-inter), sans-serif;
          color: #3F3C36; background: rgba(243,238,228,.92); padding: 2px 9px; border-radius: 999px; box-shadow: 0 0 0 1px rgba(63,60,54,.14); animation: sslIn .4s ease-out both }
        @keyframes ping2 { 0% { transform: scale(.6); opacity: .9 } 100% { transform: scale(2.4); opacity: 0 } }
        ${LABEL_CSS}
      `}</style>
    </div>
  );
});

/** Compass bearing of the last ~70 m of a route ([lng, lat] points), i.e. the direction you walk up to the shop. */
function approachBearing(coords) {
  const end = coords[coords.length - 1];
  const cos = Math.cos((end[1] * Math.PI) / 180);
  let from = coords[0];
  for (let i = coords.length - 2; i >= 0; i--) {
    from = coords[i];
    if (Math.hypot((end[0] - from[0]) * 111320 * cos, (end[1] - from[1]) * 110540) > 70) break;
  }
  const dx = (end[0] - from[0]) * cos, dy = end[1] - from[1];
  return dx || dy ? (Math.atan2(dx, dy) * 180) / Math.PI : 0;
}

function grad(t, c1 = '#9AC5E6', c2 = '#0B1F3A') {
  const p = Math.max(0.0001, Math.min(0.9989, t));
  return ['interpolate', ['linear'], ['line-progress'], 0, c1, p, c2, p + 0.001, 'rgba(0,0,0,0)', 1, 'rgba(0,0,0,0)'];
}

export default SetuMap;
export { PALETTE };
