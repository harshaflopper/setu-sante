'use client';
// Browser helpers: device id, API calls, formatting, offline queue.

export function deviceId() {
  if (typeof window === 'undefined') return null;
  let id = localStorage.getItem('ss_device');
  if (!id) {
    id = 'd-' + (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));
    localStorage.setItem('ss_device', id);
  }
  return id;
}

// --- which shops this phone may run: the secret key the server gave it, per shop (by id and by slug)
const KK = 'ss_keys';
const keys = () => { try { return JSON.parse(localStorage.getItem(KK) || '{}'); } catch { return {}; } };
let activeKey = null;
/** Remember the key for a shop (from /api/shop/:id/claim). */
export function saveShopKey({ shop_id, slug, key }) {
  const k = keys(); if (shop_id) k[shop_id] = key; if (slug) k[slug] = key;
  localStorage.setItem(KK, JSON.stringify(k));
}
/** The shop this screen works for: its key goes with every call. Returns false if this phone has no key for it. */
export function useShopKey(shop) { activeKey = shop ? keys()[shop] || null : null; return !!activeKey; }
export const shopKeyFor = (shop) => keys()[shop] || null;

export async function api(path, { method = 'GET', body, signal } = {}) {
  const h = {};
  if (body) h['Content-Type'] = 'application/json';
  if (activeKey) h['x-shop-key'] = activeKey;
  const res = await fetch(`/api/${path}`, {
    method,
    signal,
    headers: h,
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch {}
  if (!res.ok) {
    const e = new Error(data?.error || `Request failed (${res.status})`);
    e.status = res.status; e.code = data?.code;
    throw e;
  }
  return data;
}

// --- offline queue for shop writes (bills, stock, khata). Retries when the network returns.
const QK = 'ss_queue';
export function queued() { try { return JSON.parse(localStorage.getItem(QK) || '[]'); } catch { return []; } }
function saveQueue(q) { localStorage.setItem(QK, JSON.stringify(q)); window.dispatchEvent(new Event('ss-queue')); }
export async function apiOrQueue(path, body) {
  try {
    return { data: await api(path, { method: 'POST', body }), queued: false };
  } catch (e) {
    if (e.status) throw e; // server answered: real error, do not queue
    saveQueue([...queued(), { path, body, at: Date.now() }]);
    return { data: null, queued: true };
  }
}
export async function flushQueue() {
  const q = queued();
  if (!q.length || !navigator.onLine) return 0;
  const left = [];
  for (const job of q) {
    try { await api(job.path, { method: 'POST', body: job.body }); }
    catch (e) { if (!e.status) left.push(job); }
  }
  saveQueue(left);
  return q.length - left.length;
}

// --- formatting
export const rupee = (n, frac = false) =>
  '₹' + Number(n || 0).toLocaleString('en-IN', { minimumFractionDigits: frac ? 2 : 0, maximumFractionDigits: frac ? 2 : Number(n) % 1 ? 2 : 0 });

export function dist(m, t) {
  if (m == null) return '';
  return m < 950 ? `${Math.round(m / 10) * 10} ${t('m')}` : `${(m / 1000).toFixed(m < 9500 ? 1 : 0)} ${t('km')}`;
}

export function ago(ts, t) {
  const s = (Date.now() - new Date(ts).getTime()) / 1000;
  if (s < 90) return t('just_now');
  if (s < 3600) return t('min_ago', { n: Math.round(s / 60) });
  if (s < 86400) return t('hr_ago', { n: Math.round(s / 3600) });
  return t('day_ago', { n: Math.round(s / 86400) });
}

/** The same estimate as numbers: minutes, and whether it is a walk or a bus/auto ride. */
export function travelParts(m) {
  const road = (m || 0) * 1.3;
  return road < 2500 ? { min: Math.max(1, Math.round(road / 75)), mode: 'walk' } : { min: Math.max(3, Math.round(road / 330 + 4)), mode: 'bus' };
}

/** Travel estimate along village roads (detour factor 1.3). */
export function travel(m, t) {
  const road = m * 1.3;
  if (road < 2500) return t('walk_min', { m: Math.max(1, Math.round(road / 75)) });
  return t('bus_min', { m: Math.max(3, Math.round(road / 330 + 4)) });
}

/** One-way hash of this phone's id. Live events meant for this phone carry it, so the device id itself is never public. */
export async function deviceKey() {
  const d = deviceId();
  if (!d || typeof crypto === 'undefined' || !crypto.subtle) return null;
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('ss:' + d));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('').slice(0, 32);
}

export function freshness(ts) {
  const h = (Date.now() - new Date(ts).getTime()) / 36e5;
  return h < 24 ? 'fresh' : h < 24 * 7 ? 'aging' : 'old';
}

export function haversine(a, b) {
  const R = 6371000, toR = Math.PI / 180;
  const dLat = (b.lat - a.lat) * toR, dLng = (b.lng - a.lng) * toR;
  const x = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * toR) * Math.cos(b.lat * toR) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(x));
}

export function isOpen(opens, closes) {
  if (!opens || !closes) return true;
  const now = new Date();
  const m = now.getHours() * 60 + now.getMinutes();
  const p = (s) => { const [h, mm] = s.split(':').map(Number); return h * 60 + mm; };
  return m >= p(opens) && m <= p(closes);
}

export const vibrate = (p = 12) => { try { navigator.vibrate?.(p); } catch {} };

/** Fire-and-forget step log for the server (voice diagnostics on real phones). */
export function clientLog(ev, data = {}) {
  try { fetch('/api/log', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ev, data }), keepalive: true }).catch(() => {}); } catch {}
}
