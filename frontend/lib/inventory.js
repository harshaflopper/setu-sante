'use client';
// Client helpers for the inventory screens: product photo crops, the add-stock session clock, display text.

/** Crop box_2d ([ymin,xmin,ymax,xmax] in 0..1000) out of a photo; returns a small square JPEG data URL. */
export async function cropPhoto(dataUrl, box, size = 320) {
  const img = await new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = dataUrl; });
  let [y0, x0, y1, x1] = box || [0, 0, 1000, 1000];
  const pad = 30;
  y0 = Math.max(0, y0 - pad); x0 = Math.max(0, x0 - pad); y1 = Math.min(1000, y1 + pad); x1 = Math.min(1000, x1 + pad);
  let sx = (x0 / 1000) * img.width, sy = (y0 / 1000) * img.height, sw = ((x1 - x0) / 1000) * img.width, sh = ((y1 - y0) / 1000) * img.height;
  const side = Math.max(sw, sh);
  sx = Math.max(0, Math.min(img.width - side, sx - (side - sw) / 2));
  sy = Math.max(0, Math.min(img.height - side, sy - (side - sh) / 2));
  const s = Math.min(side, img.width, img.height);
  const c = document.createElement('canvas');
  c.width = size; c.height = size;
  const g = c.getContext('2d');
  g.fillStyle = '#F5F2EB'; g.fillRect(0, 0, size, size);
  g.drawImage(img, sx, sy, s, s, 0, 0, size, size);
  let q = 0.8, out = c.toDataURL('image/jpeg', q);
  while (out.length > 150000 && q > 0.4) { q -= 0.1; out = c.toDataURL('image/jpeg', q); }
  return out;
}

/** Grab a frame from a <video> as a JPEG data URL (long side max px). */
export function grabFrame(video, max = 1280) {
  const w = video.videoWidth, h = video.videoHeight;
  const s = Math.min(1, max / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.round(w * s); c.height = Math.round(h * s);
  c.getContext('2d').drawImage(video, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.85);
}

// --- add-stock clock: proves "Y items in X minutes". A gap of 30+ min starts a new sitting.
const SK = 'ss_stock_session';
export function readSession(shopId) {
  try {
    const all = JSON.parse(localStorage.getItem(SK) || '{}');
    return all[shopId] || { items: 0, ms: 0, sitting: null };
  } catch { return { items: 0, ms: 0, sitting: null }; }
}
export function tickSession(shopId, added) {
  const all = (() => { try { return JSON.parse(localStorage.getItem(SK) || '{}'); } catch { return {}; } })();
  const s = all[shopId] || { items: 0, ms: 0, sitting: null };
  const now = Date.now();
  if (!s.sitting || now - s.sitting.last > 30 * 60 * 1000) s.sitting = { start: now, last: now, items: 0 };
  s.ms += now - s.sitting.last; // time between saves counts; first save of a sitting adds 0
  s.sitting.last = now; s.sitting.items += added; s.items += added;
  all[shopId] = s;
  localStorage.setItem(SK, JSON.stringify(all));
  return s;
}
export function startSitting(shopId) {
  const all = (() => { try { return JSON.parse(localStorage.getItem(SK) || '{}'); } catch { return {}; } })();
  const s = all[shopId] || { items: 0, ms: 0, sitting: null };
  const now = Date.now();
  if (!s.sitting || now - s.sitting.last > 30 * 60 * 1000) { s.sitting = { start: now, last: now, items: 0 }; all[shopId] = s; localStorage.setItem(SK, JSON.stringify(all)); }
  return s;
}

export function duration(ms, lang) {
  const m = Math.max(1, Math.round(ms / 60000));
  if (m < 60) return lang === 'kn' ? `${m} ನಿಮಿಷ` : `${m} min`;
  const h = Math.floor(m / 60), r = m % 60;
  return lang === 'kn' ? `${h} ಗಂ ${r} ನಿ` : `${h} h ${r} min`;
}

export const nf = (n) => {
  const v = Number(n);
  if (!isFinite(v)) return '';
  return Number.isInteger(v) ? String(v) : v.toFixed(v < 10 ? 2 : 1).replace(/\.?0+$/, '');
};

/** Show a stock quantity the way a shopkeeper says it: 3084 g -> 3.1 kg */
export function qtyText(q, unit) {
  const n = Number(q);
  if (unit === 'g' && n >= 1000) return `${nf(n / 1000)} kg`;
  if (unit === 'ml' && n >= 1000) return `${nf(n / 1000)} l`;
  if (unit === 'kg' && n > 0 && n < 1) return `${Math.round(n * 1000)} g`;
  return `${nf(n)} ${unit}`;
}

/** price per sensible unit: items kept in g / ml are priced per kg / l */
export function priceText(p, unit) {
  if (p == null) return null;
  const n = Number(p);
  if (unit === 'g') return `₹${nf(Math.round(n * 1000))}/kg`;
  if (unit === 'ml') return `₹${nf(Math.round(n * 1000))}/l`;
  return `₹${nf(n)}`;
}

export const photoUrl = (shopId, itemId, v = '') => `/api/photo/${shopId}/${itemId}${v ? `?v=${v}` : ''}`;

export function daysUntil(date) {
  if (!date) return null;
  return Math.round((new Date(date + 'T00:00:00') - new Date(new Date().toDateString())) / 86400000);
}
