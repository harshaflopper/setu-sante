'use client';
// Real map (MapLibre + OpenFreeMap tiles, free, no key) painted in LastDukan colours.
// Shops are tiny painted shopfronts. The search ring grows village by village.
import { useEffect, useRef } from 'react';
import { shopfrontSVG } from './Art';

const STYLE_URL = 'https://tiles.openfreemap.org/styles/positron';

const PALETTES = {
  day: { bg: '#F3EBDB', water: '#C6DCE0', green: '#E2E6C8', building: '#E9DDC6', road: '#DCCAA6', major: '#CDA25A', label: '#5A6390', halo: '#F3EBDB', boundary: '#CDBF9F', ring: '#E9A912', route: '#1F2A5C' },
  night: { bg: '#151C42', water: '#10294F', green: '#18234C', building: '#1C2550', road: '#27326A', major: '#3A4790', label: '#8F98C9', halo: '#151C42', boundary: '#2A3466', ring: '#E9A912', route: '#E9A912' },
};

function circle(center, radiusKm, steps = 72) {
  const coords = [];
  const latR = radiusKm / 110.574;
  const lngR = radiusKm / (111.32 * Math.cos((center.lat * Math.PI) / 180));
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    coords.push([center.lng + lngR * Math.cos(a), center.lat + latR * Math.sin(a)]);
  }
  return { type: 'Feature', geometry: { type: 'Polygon', coordinates: [coords] }, properties: {} };
}

// A gentle curve between two points, cut at progress t (0..1).
function arc(from, to, t = 1, steps = 48) {
  const mx = (from.lng + to.lng) / 2;
  const my = (from.lat + to.lat) / 2;
  const dx = to.lng - from.lng;
  const dy = to.lat - from.lat;
  const cx = mx - dy * 0.25;
  const cy = my + dx * 0.25;
  const pts = [];
  const n = Math.max(2, Math.round(steps * t));
  for (let i = 0; i <= n; i++) {
    const s = (i / steps);
    const x = (1 - s) * (1 - s) * from.lng + 2 * (1 - s) * s * cx + s * s * to.lng;
    const y = (1 - s) * (1 - s) * from.lat + 2 * (1 - s) * s * cy + s * s * to.lat;
    pts.push([x, y]);
  }
  return { type: 'Feature', geometry: { type: 'LineString', coordinates: pts }, properties: {} };
}

function paint(map, p) {
  for (const layer of map.getStyle().layers) {
    const id = layer.id.toLowerCase();
    try {
      if (layer.type === 'background') map.setPaintProperty(layer.id, 'background-color', p.bg);
      else if (layer.type === 'raster') map.setLayoutProperty(layer.id, 'visibility', 'none');
      else if (layer.type === 'fill') {
        if (id.includes('water')) map.setPaintProperty(layer.id, 'fill-color', p.water);
        else if (id.includes('building')) map.setPaintProperty(layer.id, 'fill-color', p.building);
        else if (/park|wood|grass|landcover|landuse|forest|farm/.test(id)) map.setPaintProperty(layer.id, 'fill-color', p.green);
        else map.setPaintProperty(layer.id, 'fill-color', p.bg);
      } else if (layer.type === 'line') {
        if (/water|river|stream|canal/.test(id)) map.setPaintProperty(layer.id, 'line-color', p.water);
        else if (/boundary|admin/.test(id)) map.setPaintProperty(layer.id, 'line-color', p.boundary);
        else if (/motorway|trunk|primary/.test(id)) map.setPaintProperty(layer.id, 'line-color', p.major);
        else map.setPaintProperty(layer.id, 'line-color', p.road);
      } else if (layer.type === 'symbol') {
        if (/poi|housenum|transit|aerodrome|airport/.test(id)) map.setLayoutProperty(layer.id, 'visibility', 'none');
        else {
          map.setPaintProperty(layer.id, 'text-color', p.label);
          map.setPaintProperty(layer.id, 'text-halo-color', p.halo);
        }
      } else if (layer.type === 'fill-extrusion') map.setLayoutProperty(layer.id, 'visibility', 'none');
    } catch {
      /* some layers use expressions we leave alone */
    }
  }
}

export default function VillageMap({
  variant = 'day',
  home,
  shops = [],
  statuses = {},
  places = [],
  ringKm = 0,
  route = null,
  focus = null,
  pulses = [],
  arcs = [],
  interactive = false,
  className = '',
  fitPadding = 40,
}) {
  const box = useRef(null);
  const mapRef = useRef(null);
  const glRef = useRef(null);
  const pinEls = useRef({});
  const ready = useRef(false);
  const ringNow = useRef(0);
  const seenPulses = useRef(new Set());
  const liveArcs = useRef([]);
  const p = PALETTES[variant];

  // Create the map once.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const gl = (await import('maplibre-gl')).default;
      if (cancelled || !box.current) return;
      glRef.current = gl;
      const map = new gl.Map({
        container: box.current,
        style: STYLE_URL,
        center: [home.lng, home.lat],
        zoom: 12,
        interactive,
        attributionControl: { compact: true },
        fadeDuration: 0,
      });
      mapRef.current = map;
      map.on('load', () => {
        paint(map, p);
        map.addSource('ring', { type: 'geojson', data: circle(home, 0.01) });
        map.addLayer({ id: 'ring-fill', type: 'fill', source: 'ring', paint: { 'fill-color': p.ring, 'fill-opacity': variant === 'night' ? 0.12 : 0.16 } });
        map.addLayer({ id: 'ring-line', type: 'line', source: 'ring', paint: { 'line-color': p.ring, 'line-width': 3, 'line-dasharray': [2, 1.5] } });
        map.addSource('route', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        map.addLayer({ id: 'route-line', type: 'line', source: 'route', layout: { 'line-cap': 'round' }, paint: { 'line-color': p.route, 'line-width': 4.5, 'line-dasharray': [0.1, 1.8] } });
        map.addSource('arcs', { type: 'geojson', data: { type: 'FeatureCollection', features: [] } });
        map.addLayer({ id: 'arcs-line', type: 'line', source: 'arcs', layout: { 'line-cap': 'round' }, paint: { 'line-color': ['get', 'color'], 'line-width': 3, 'line-opacity': ['get', 'opacity'] } });

        const pts = [home, ...shops];
        const lngs = pts.map((s) => s.lng);
        const lats = pts.map((s) => s.lat);
        map.fitBounds([[Math.min(...lngs), Math.min(...lats)], [Math.max(...lngs), Math.max(...lats)]], { padding: fitPadding, duration: 0 });

        // You-are-here
        const me = document.createElement('div');
        me.className = `ld-me ${variant === 'night' ? 'ld-me-night' : ''}`;
        me.innerHTML = '<span class="ld-me-dot"></span>';
        new gl.Marker({ element: me }).setLngLat([home.lng, home.lat]).addTo(map);

        for (const pl of places) {
          const el = document.createElement('div');
          el.className = `ld-place ${variant === 'night' ? 'ld-place-night' : ''}`;
          el.innerHTML = `<b>${pl.kn}</b><small>${pl.en}</small>`;
          new gl.Marker({ element: el, anchor: 'bottom', offset: pl.offset || [0, -18] }).setLngLat([pl.lng, pl.lat]).addTo(map);
        }

        for (const s of shops) {
          const el = document.createElement('div');
          el.className = 'ld-pin';
          el.innerHTML = `<div class="ld-pin-art">${shopfrontSVG(s.category, 34)}</div>`;
          pinEls.current[s.id] = el;
          new gl.Marker({ element: el, anchor: 'bottom' }).setLngLat([s.lng, s.lat]).addTo(map);
        }
        ready.current = true;
        applyStatuses();
        animateRing(ringKm);
        drawRoute(route);
      });
    })();
    return () => {
      cancelled = true;
      if (mapRef.current) mapRef.current.remove();
      mapRef.current = null;
      ready.current = false;
      pinEls.current = {};
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function applyStatuses() {
    for (const [id, el] of Object.entries(pinEls.current)) {
      // Keep MapLibre's own marker classes; only swap our status class.
      [...el.classList].filter((c) => c.startsWith('ld-pin-')).forEach((c) => el.classList.remove(c));
      el.classList.add(`ld-pin-${statuses[id] || 'idle'}`);
    }
  }

  function animateRing(target) {
    const map = mapRef.current;
    if (!map || !ready.current) return;
    const from = ringNow.current;
    const t0 = performance.now();
    const dur = 900;
    const step = (t) => {
      const k = Math.min(1, (t - t0) / dur);
      const e = 1 - Math.pow(1 - k, 3);
      const r = from + (target - from) * e;
      ringNow.current = r;
      const src = map.getSource('ring');
      if (src) src.setData(circle(home, Math.max(0.01, r)));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  function drawRoute(r) {
    const map = mapRef.current;
    if (!map || !ready.current) return;
    const src = map.getSource('route');
    if (!src) return;
    if (!r) return src.setData({ type: 'FeatureCollection', features: [] });
    const t0 = performance.now();
    const step = (t) => {
      const k = Math.min(1, (t - t0) / 1200);
      src.setData(arc(r.from, r.to, k));
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  useEffect(applyStatuses, [statuses]);
  useEffect(() => animateRing(ringKm), [ringKm]);
  useEffect(() => drawRoute(route), [route]);

  useEffect(() => {
    const map = mapRef.current;
    if (map && ready.current && focus) map.flyTo({ center: [focus.lng, focus.lat], zoom: focus.zoom || 14, duration: 1400, essential: true });
  }, [focus]);

  // Stage view: a light pulse where something happened.
  useEffect(() => {
    const map = mapRef.current;
    const gl = glRef.current;
    if (!map || !gl || !ready.current) return;
    for (const pulse of pulses) {
      if (seenPulses.current.has(pulse.id)) continue;
      seenPulses.current.add(pulse.id);
      const el = document.createElement('div');
      el.className = 'ld-ping';
      el.style.setProperty('--ping', pulse.color || '#E9A912');
      const m = new gl.Marker({ element: el }).setLngLat([pulse.lng, pulse.lat]).addTo(map);
      setTimeout(() => m.remove(), 2600);
    }
  }, [pulses]);

  // Stage view: arcs from customer to shop that draw and fade.
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready.current) return;
    const known = new Set(liveArcs.current.map((a) => a.id));
    for (const a of arcs) if (!known.has(a.id)) liveArcs.current.push({ ...a, t0: performance.now() });
    let raf;
    const step = (t) => {
      const src = map.getSource('arcs');
      if (!src) return;
      liveArcs.current = liveArcs.current.filter((a) => t - a.t0 < 4200);
      src.setData({
        type: 'FeatureCollection',
        features: liveArcs.current.map((a) => {
          const age = t - a.t0;
          const f = arc(a.from, a.to, Math.min(1, age / 1100));
          f.properties = { color: a.color || '#E9A912', opacity: age < 2600 ? 1 : Math.max(0, 1 - (age - 2600) / 1600) };
          return f;
        }),
      });
      if (liveArcs.current.length) raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [arcs]);

  return <div ref={box} className={`ld-map ${className}`} style={{ background: p.bg }} />;
}
