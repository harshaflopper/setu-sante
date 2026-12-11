'use client';
// Place names and landmarks drawn as HTML on top of the map. Map symbol layers can't shape Kannada
// (conjuncts break), so village names, lakes and landmarks (temple, school, hospital, bus stand, market)
// are real DOM text: proper Kannada, our fonts, and room for small landmark markers that villagers navigate by.
import maplibregl from 'maplibre-gl';
import { LANDMARK_ICON } from './landmarkIcons';

const PLACE = { city: 0, town: 1, suburb: 2, village: 3, quarter: 4, neighbourhood: 4, locality: 5, hamlet: 5 };
export { LANDMARK_ICON };
const ICON = LANDMARK_ICON;
const svg = (k) => `<svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${ICON[k]}</svg>`;
function landmarkOf(p) {
  const c = p.class, s = p.subclass;
  if (c === 'place_of_worship') return s === 'hindu' ? 'temple' : 'worship';
  if (c === 'school' || c === 'college') return 'school';
  if (c === 'hospital') return 'hospital';
  if (c === 'bus') return 'bus';
  if (c === 'grocery' && s === 'marketplace') return 'market';
  if (c === 'railway' && s === 'station') return 'train';
  if (c === 'bank') return 'bank';
  return null;
}
const LM_PRIO = { market: 0, bus: 0, temple: 1, hospital: 1, train: 1, school: 2, worship: 2, bank: 4 };

/**
 * createLabels(map, { lang, avoid }) → { setLang(lang), refresh(), remove() }
 * avoid(): screen boxes [x0,y0,x1,y1] already taken (shop pins), so labels never sit under them.
 */
export function createLabels(map, { lang = 'kn', avoid = () => [] } = {}) {
  const pool = new Map(); // key -> { marker, el, html }
  let L = lang, timer = 0, dead = false;
  const nameOf = (p) => (L === 'kn' ? p['name:kn'] || p.name : p['name:en'] || p['name:latin'] || p.name);

  function update() {
    if (dead || !map.getSource('openmaptiles')) return;
    const z = map.getZoom(), cont = map.getContainer(), W = cont.clientWidth, H = cont.clientHeight;
    const cand = new Map();
    const put = (key, o) => { const old = cand.get(key); if (!old || o.prio < old.prio) cand.set(key, o); };
    for (const f of map.querySourceFeatures('openmaptiles', { sourceLayer: 'place' })) {
      const p = f.properties, r = PLACE[p.class];
      if (r == null || f.geometry.type !== 'Point') continue;
      if ((z < 9.5 && r > 1) || (z < 11 && r > 2) || (z < 12.2 && r > 3) || (z < 14 && r > 4)) continue;
      const text = nameOf(p);
      if (!text) continue;
      put(`p:${p.name}`, { kind: 'place', cls: p.class, text, ll: f.geometry.coordinates, prio: r * 10 + Math.min(9, p.rank || 0) });
    }
    if (z >= 11.5) for (const f of map.querySourceFeatures('openmaptiles', { sourceLayer: 'water_name' })) {
      const p = f.properties;
      if (f.geometry.type !== 'Point' || !p.name) continue;
      put(`w:${p.name}`, { kind: 'water', text: nameOf(p), ll: f.geometry.coordinates, prio: 25 });
    }
    if (z >= 13.8) for (const f of map.querySourceFeatures('openmaptiles', { sourceLayer: 'poi' })) {
      const p = f.properties, icon = landmarkOf(p);
      if (!icon || !p.name || f.geometry.type !== 'Point') continue;
      if (icon === 'bank' && z < 15.5) continue;
      put(`l:${icon}:${p.name}:${f.geometry.coordinates.map((v) => v.toFixed(4))}`, { kind: 'landmark', icon, text: nameOf(p), ll: f.geometry.coordinates, prio: 30 + (LM_PRIO[icon] ?? 3) * 4 + (p['name:kn'] ? 0 : 2) });
    }
    const boxes = [...avoid()];
    const hit = (b) => boxes.some((q) => b[0] < q[2] && b[2] > q[0] && b[1] < q[3] && b[3] > q[1]);
    const keep = new Map();
    for (const [key, o] of [...cand.entries()].sort((a, b) => a[1].prio - b[1].prio)) {
      if (keep.size >= 34) break;
      const pt = map.project(o.ll);
      if (pt.x < -40 || pt.y < -20 || pt.x > W + 40 || pt.y > H + 20) continue;
      const big = o.kind === 'place' && PLACE[o.cls] <= 2;
      const cw = (L === 'kn' ? 7.2 : 6.4) * (big ? 1.18 : 1), w = Math.min(190, o.text.length * cw + (o.kind === 'landmark' ? 30 : 14));
      const b = o.kind === 'landmark' ? [pt.x - 12, pt.y - 12, pt.x + w - 12, pt.y + 12] : [pt.x - w / 2, pt.y - 11, pt.x + w / 2, pt.y + 11];
      if (hit(b)) continue;
      boxes.push(b); keep.set(key, o);
    }
    for (const [key, p] of pool) if (!keep.has(key)) { p.el.classList.add('ssl-out'); const mk = p.marker; setTimeout(() => mk.remove(), 180); pool.delete(key); }
    for (const [key, o] of keep) {
      const esc = o.text.replace(/[<&]/g, (c) => (c === '<' ? '&lt;' : '&amp;'));
      const html = o.kind === 'landmark' ? `<span class="ssl-ic">${svg(o.icon)}</span><span class="ssl-t">${esc}</span>` : esc;
      let p = pool.get(key);
      if (!p) {
        const el = document.createElement('div');
        el.className = `ssl ssl-${o.kind}${o.cls ? ` ssl-${o.cls}` : ''}`;
        el.innerHTML = html;
        const marker = new maplibregl.Marker({ element: el, anchor: o.kind === 'landmark' ? 'left' : 'center', offset: o.kind === 'landmark' ? [-12, 0] : [0, 0] }).setLngLat(o.ll).addTo(map);
        p = { marker, el, html }; pool.set(key, p);
      } else if (p.html !== html) { p.el.innerHTML = html; p.html = html; }
    }
  }
  const schedule = () => { clearTimeout(timer); timer = setTimeout(update, 90); };
  map.on('moveend', schedule);
  map.on('idle', schedule);
  schedule();
  return {
    setLang(l) { if (l !== L) { L = l; for (const p of pool.values()) p.marker.remove(); pool.clear(); schedule(); } },
    refresh: schedule,
    remove() { dead = true; clearTimeout(timer); map.off('moveend', schedule); map.off('idle', schedule); for (const p of pool.values()) p.marker.remove(); pool.clear(); },
  };
}

/** Styles for the labels (inserted once by SetuMap). */
export const LABEL_CSS = `
.ssl { pointer-events: none; white-space: nowrap; font-family: var(--font-kn), var(--font-inter), system-ui, sans-serif; color: #3A3833;
  text-shadow: 0 0 2px #EEE8DC, 0 0 2px #EEE8DC, 0 0 4px #EEE8DC, 0 0 6px rgba(238,232,220,.9); animation: sslIn .22s ease-out both; z-index: 0 }
.ssl-out { animation: sslOut .18s ease-in both }
@keyframes sslIn { from { opacity: 0; transform: translateY(3px) } to { opacity: 1 } }
@keyframes sslOut { to { opacity: 0 } }
.ssl-place { font-size: 12px; font-weight: 600; letter-spacing: .01em }
.ssl-village, .ssl-hamlet, .ssl-locality, .ssl-neighbourhood, .ssl-quarter { font-size: 11.5px; font-weight: 600; color: #4A4740 }
.ssl-suburb { font-size: 12.5px; font-weight: 700; color: #34322D; letter-spacing: .02em }
.ssl-town { font-size: 14px; font-weight: 700; color: #262521 }
.ssl-city { font-size: 16px; font-weight: 800; color: #1E1D1A; letter-spacing: .02em }
.ssl-water { font-size: 11px; font-weight: 600; color: #4F6C68; text-shadow: 0 0 2px #CFDAD6, 0 0 4px #CFDAD6 }
.ssl-landmark { display: flex; align-items: center; gap: 5px; font-size: 11px; font-weight: 600; color: #3F3C36 }
.ssl-landmark .ssl-ic { display: grid; place-items: center; width: 22px; height: 22px; border-radius: 999px; background: #2B2A27; color: #F3EEE4;
  box-shadow: 0 0 0 2px #F3EEE4, 0 3px 8px rgba(43,42,39,.25); text-shadow: none }
.ssl-landmark .ssl-t { max-width: 150px; overflow: hidden; text-overflow: ellipsis }
.ss-rmark { display: flex; align-items: center; gap: 6px; padding: 2px 10px 2px 2px; border-radius: 999px; background: #FFFFFF; color: #0B1F3A;
  font: 700 11.5px/1 var(--font-kn), var(--font-inter), system-ui, sans-serif; white-space: nowrap; pointer-events: none;
  box-shadow: 0 0 0 1px rgba(0,0,0,.06), 0 6px 16px rgba(22,21,19,.18); animation: ssRm .42s cubic-bezier(.2,1.4,.4,1) both; z-index: 2 }
.ss-rmark-ic { display: grid; place-items: center; width: 22px; height: 22px; border-radius: 999px; background: #0B1F3A; color: #fff }
.ss-rmark-t { max-width: 140px; overflow: hidden; text-overflow: ellipsis; padding: 4px 0 }
.ss-rmark-min { padding: 2px } .ss-rmark-min .ss-rmark-t { display: none }
@keyframes ssRm { from { opacity: 0; transform: scale(.6) } to { opacity: 1; transform: none } }
`;
