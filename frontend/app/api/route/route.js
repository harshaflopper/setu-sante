import { json, route, need } from '@/lib/server/http';
import { rpc } from '@/lib/server/db';

// GET /api/route?from=lat,lng&to=lat,lng&mode=foot|car
// -> road route from public OSRM servers (straight line as fallback), plus the landmarks you pass on the way,
//    the way villagers give directions: "pass the temple, through Kyatasandra, next to the bus stand".
const HOSTS = { foot: 'https://routing.openstreetmap.de/routed-foot/route/v1/foot', car: 'https://routing.openstreetmap.de/routed-car/route/v1/driving' };

// What people actually steer by, most useful first.
const PRIO = { bus: 0, temple: 0, market: 0.5, school: 1, hospital: 1.2, fuel: 1, train: 1, police: 2, cinema: 2, worship: 2, place: 2.5, bank: 3, office: 3 };

// "K.S. Fuel Station (MRPL)" -> "K.S. Fuel Station": brackets are noise when you are looking out of a bus window
const tidy = (n) => String(n).replace(/\s*[(（][^)）]*[)）]\s*/g, ' ').replace(/\s+/g, ' ').trim();

async function landmarks(geometry, total) {
  let rows = [];
  try { rows = await rpc('ss_route_landmarks', { p_route: JSON.stringify(geometry) }); } catch { return []; }
  const long = total > 2500;
  const cand = rows.filter((r) => r.kind === 'place'
    ? long && r.along > 300 && r.along < total - 300
    : r.along > 40 && r.along < total - 25);
  // one entry per name (bus stops come in pairs on both sides of the road)
  const byName = new Map();
  for (const r of cand) { const k = `${r.kind}:${r.name}`; const o = byName.get(k); if (!o || r.off < o.off) byName.set(k, r); }
  const gap = Math.max(180, total / 8), picked = [];
  for (const r of [...byName.values()].sort((a, b) => (PRIO[a.kind] ?? 3) - (PRIO[b.kind] ?? 3) || a.off - b.off)) {
    if (picked.length >= 3) break;
    if (picked.every((x) => Math.abs(x.along - r.along) > gap)) picked.push(r);
  }
  return picked.sort((a, b) => a.along - b.along)
    .map((r) => ({ kind: r.kind, name: tidy(r.name), name_kn: tidy(r.name_kn || r.name), along: Math.round(r.along), ll: [r.lng, r.lat] }));
}

export const GET = route(async (req) => {
  const p = req.nextUrl.searchParams;
  const [aLat, aLng] = (p.get('from') || '').split(',').map(Number);
  const [bLat, bLng] = (p.get('to') || '').split(',').map(Number);
  need([aLat, aLng, bLat, bLng].every(isFinite), 'from and to needed');
  const mode = p.get('mode') === 'car' ? 'car' : 'foot';
  let out = null;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 6000);
    const res = await fetch(`${HOSTS[mode]}/${aLng},${aLat};${bLng},${bLat}?overview=full&geometries=geojson`, { signal: ctrl.signal, next: { revalidate: 3600 } });
    clearTimeout(t);
    const d = await res.json();
    const r = d.routes?.[0];
    if (r) out = { geometry: r.geometry, distance: r.distance, duration: r.duration, mode, road: true };
  } catch {}
  if (!out) {
    const dist = Math.hypot((bLat - aLat) * 111000, (bLng - aLng) * 108000);
    out = { geometry: { type: 'LineString', coordinates: [[aLng, aLat], [bLng, bLat]] }, distance: dist * 1.3,
      duration: (dist * 1.3) / (mode === 'car' ? 8 : 1.3), mode, road: false };
  }
  out.landmarks = out.road ? await landmarks(out.geometry, out.distance) : [];
  // the road route starts and ends on the nearest road: join it to the person and to the shop door so the line
  // on the map really goes from you to the shop
  if (out.road) {
    const c = out.geometry.coordinates, gap = (p, q) => Math.hypot((p[1] - q[1]) * 111000, (p[0] - q[0]) * 108000);
    if (gap(c[0], [aLng, aLat]) > 4) c.unshift([aLng, aLat]);
    if (gap(c[c.length - 1], [bLng, bLat]) > 4) c.push([bLng, bLat]);
  }
  return json(out);
});
