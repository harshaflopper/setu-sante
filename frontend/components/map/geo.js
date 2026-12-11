// Small geometry helpers for map effects (no turf dependency).
const R = 6371008.8;
const rad = (d) => (d * Math.PI) / 180;
const deg = (r) => (r * 180) / Math.PI;

/** Point at distance (m) and bearing (deg) from [lng, lat]. */
export function dest([lng, lat], meters, bearing) {
  const d = meters / R, b = rad(bearing), p1 = rad(lat), l1 = rad(lng);
  const p2 = Math.asin(Math.sin(p1) * Math.cos(d) + Math.cos(p1) * Math.sin(d) * Math.cos(b));
  const l2 = l1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(p1), Math.cos(d) - Math.sin(p1) * Math.sin(p2));
  return [deg(l2), deg(p2)];
}

export function circle(center, meters, steps = 64) {
  const ring = [];
  for (let i = 0; i <= steps; i++) ring.push(dest(center, meters, (i / steps) * 360));
  return ring;
}

export const polygon = (ring, props = {}) => ({ type: 'Feature', properties: props, geometry: { type: 'Polygon', coordinates: [ring] } });
export const line = (coords, props = {}) => ({ type: 'Feature', properties: props, geometry: { type: 'LineString', coordinates: coords } });
export const point = (c, props = {}) => ({ type: 'Feature', properties: props, geometry: { type: 'Point', coordinates: c } });
export const fc = (features = []) => ({ type: 'FeatureCollection', features });

/** Radar wedge from `from` to `to` degrees. */
export function sector(center, meters, from, to, steps = 18) {
  const ring = [center];
  for (let i = 0; i <= steps; i++) ring.push(dest(center, meters, from + ((to - from) * i) / steps));
  ring.push(center);
  return ring;
}

/** Curved arc between two [lng,lat] points (quadratic bezier, bulging to the left). */
export function arc(a, b, bend = 0.22, steps = 40) {
  const mx = (a[0] + b[0]) / 2, my = (a[1] + b[1]) / 2;
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const c = [mx - dy * bend, my + dx * bend];
  const out = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps, u = 1 - t;
    out.push([u * u * a[0] + 2 * u * t * c[0] + t * t * b[0], u * u * a[1] + 2 * u * t * c[1] + t * t * b[1]]);
  }
  return out;
}

/** Point at fraction t along a polyline + cumulative-length helper. */
export function along(coords, t) {
  if (coords.length < 2) return coords[0];
  const seg = [];
  let total = 0;
  for (let i = 1; i < coords.length; i++) {
    const d = Math.hypot(coords[i][0] - coords[i - 1][0], coords[i][1] - coords[i - 1][1]);
    seg.push(d); total += d;
  }
  let target = total * Math.max(0, Math.min(1, t));
  for (let i = 0; i < seg.length; i++) {
    if (target <= seg[i]) {
      const f = seg[i] ? target / seg[i] : 0;
      return [coords[i][0] + (coords[i + 1][0] - coords[i][0]) * f, coords[i][1] + (coords[i + 1][1] - coords[i][1]) * f];
    }
    target -= seg[i];
  }
  return coords[coords.length - 1];
}

/** Hexagon bins (flat-top) of points around a centre. size = hex radius in metres. */
export function hexbin(points, center, size = 320) {
  const mLat = 111320, mLng = 111320 * Math.cos(rad(center[1]));
  const w = size * 1.5, h = Math.sqrt(3) * size;
  const bins = new Map();
  for (const p of points) {
    const x = (p.lng - center[0]) * mLng, y = (p.lat - center[1]) * mLat;
    const q = Math.round(x / w);
    const r = Math.round((y - (q & 1 ? h / 2 : 0)) / h);
    const k = `${q},${r}`;
    const b = bins.get(k) || { q, r, n: 0, miss: 0, items: {} };
    b.n++; if (!p.found) b.miss++;
    if (p.name) b.items[p.name] = (b.items[p.name] || 0) + 1;
    bins.set(k, b);
  }
  return [...bins.values()].map((b) => {
    const cx = b.q * w, cy = b.r * h + (b.q & 1 ? h / 2 : 0);
    const ring = [];
    for (let i = 0; i <= 6; i++) {
      const a = rad(60 * i);
      const s = size * 0.9;
      ring.push([center[0] + (cx + s * Math.cos(a)) / mLng, center[1] + (cy + s * Math.sin(a)) / mLat]);
    }
    const top = Object.entries(b.items).sort((x, y) => y[1] - x[1])[0]?.[0] || '';
    return polygon(ring, { n: b.n, miss: b.miss, ratio: b.miss / b.n, top, center: [center[0] + cx / mLng, center[1] + cy / mLat] });
  });
}

export const metersPerPixel = (lat, zoom) => (156543.03392 * Math.cos(rad(lat))) / 2 ** zoom;

export const easeOut = (t) => 1 - Math.pow(1 - t, 3);
export const easeInOut = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
