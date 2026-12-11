import { json, route, need } from '@/lib/server/http';
import { rpc } from '@/lib/server/db';

// GET /api/route?from=lat,lng&to=lat,lng&mode=foot|car
// -> road route from public OSRM servers (straight line as fallback), plus the landmarks you pass on the way,
//    the way villagers give directions: "pass the temple, through Kyatasandra, next to the bus stand".
const HOSTS = { foot: 'https://routing.openstreetmap.de/routed-foot/route/v1/foot', car: 'https://routing.openstreetmap.de/routed-car/route/v1/driving' };
// backup when the first server is slow or down (car roads only; walking time is worked out from the distance)
const BACKUP = 'https://router.project-osrm.org/route/v1/driving';
const WALK = 1.25; // m/s, an unhurried village walk

async function osrm(base, a, b, ms) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try {
    const res = await fetch(`${base}/${a[1]},${a[0]};${b[1]},${b[0]}?overview=full&geometries=geojson&steps=true`, { signal: ctrl.signal, next: { revalidate: 3600 } });
    const d = await res.json();
    return d.routes?.[0] || null;
  } catch { return null; } finally { clearTimeout(t); }
}

// OSRM steps -> what a person needs at each turn: which way, onto which road, how far along the route it is
function turns(r) {
  const out = [];
  let along = 0;
  for (const st of r.legs?.[0]?.steps || []) {
    const m = st.maneuver || {};
    const type = m.type === 'end of road' || m.type === 'fork' || m.type === 'on ramp' || m.type === 'off ramp' || m.type === 'merge' || m.type === 'new name' || m.type === 'continue' ? (m.modifier && m.modifier !== 'straight' ? 'turn' : 'continue') : m.type;
    const step = { type, mod: m.modifier || 'straight', name: st.name || '', at: m.location, along: Math.round(along), dist: Math.round(st.distance) };
    along += st.distance;
    // "continue straight" on a road with a new name is not a turn anyone notices: fold it into the stretch before
    const prev = out[out.length - 1];
    if (prev && (type === 'continue' || (type === 'turn' && /slight/.test(step.mod) && st.distance < 40)) && prev.type !== 'depart') { prev.dist += step.dist; continue; }
    out.push(step);
  }
  return out;
}

// What people actually steer by, most useful first.
const PRIO = { bus: 0, temple: 0, market: 0.5, school: 1, hospital: 1.2, fuel: 1, train: 1, police: 2, cinema: 2, worship: 2, place: 2.5, bank: 3, office: 3 };

// "K.S. Fuel Station (MRPL)" -> "K.S. Fuel Station": brackets are noise when you are looking out of a bus window
const tidy = (n) => String(n).replace(/\s*[(（][^)）]*[)）]\s*/g, ' ').replace(/\s+/g, ' ').trim();

async function landmarkRows(geometry) {
  try { return await rpc('ss_route_landmarks', { p_route: JSON.stringify(geometry) }); } catch { return []; }
}
function landmarks(rows, total) {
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
  // ask both servers at once; prefer the first, use the backup if the first is slow or down
  const A = [aLat, aLng], B = [bLat, bLng];
  const backup = osrm(BACKUP, A, B, 7000);
  let r = await osrm(HOSTS[mode], A, B, 5000), via = 'osm-de';
  if (!r) { r = await backup; via = 'osrm'; }
  if (r) {
    const duration = via === 'osrm' && mode === 'foot' ? r.distance / WALK : r.duration;
    out = { geometry: r.geometry, distance: r.distance, duration, mode, road: true, steps: turns(r) };
  }
  if (!out) {
    const dist = Math.hypot((bLat - aLat) * 111000, (bLng - aLng) * 108000);
    out = { geometry: { type: 'LineString', coordinates: [[aLng, aLat], [bLng, bLat]] }, distance: dist * 1.3,
      duration: (dist * 1.3) / (mode === 'car' ? 8 : 1.3), mode, road: false };
  }
  const rows = out.road ? await landmarkRows(out.geometry) : [];
  out.landmarks = out.road ? landmarks(rows, out.distance) : [];
  // each turn gets the landmark next to it, if any: "turn left at the temple" is how people say it
  if (out.steps) {
    const near = (a, b) => Math.hypot((a[1] - b[1]) * 111000, (a[0] - b[0]) * 108000);
    for (const st of out.steps) {
      if (!st.at) continue;
      let best = null;
      for (const x of rows) { const d = near(st.at, [x.lng, x.lat]); if (x.kind !== 'place' && d < 70 && (!best || d < best.d)) best = { d, x }; }
      if (best) st.mark = { kind: best.x.kind, name: tidy(best.x.name), name_kn: tidy(best.x.name_kn || best.x.name) };
    }
  } else out.steps = [{ type: 'depart', mod: 'straight', name: '', at: [aLng, aLat], along: 0, dist: Math.round(out.distance) }, { type: 'arrive', mod: 'straight', name: '', at: [bLng, bLat], along: Math.round(out.distance), dist: 0 }];
  // the road route starts and ends on the nearest road: join it to the person and to the shop door so the line
  // on the map really goes from you to the shop
  if (out.road) {
    const c = out.geometry.coordinates, gap = (p, q) => Math.hypot((p[1] - q[1]) * 111000, (p[0] - q[0]) * 108000);
    if (gap(c[0], [aLng, aLat]) > 4) c.unshift([aLng, aLat]);
    if (gap(c[c.length - 1], [bLng, bLat]) > 4) c.push([bLng, bLat]);
  }
  return json(out);
});
