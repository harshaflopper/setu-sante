import 'server-only';
import { randomBytes, timingSafeEqual, createHash } from 'crypto';
import { select, insert, update, rpc, uuidRe } from './db';
import { sha, addKey, newCode } from './owner';
import { BadRequest, need } from './http';

// A shop joins by asking. The asking phone keeps a secret ticket; the Setu Santhe team checks the owner (a phone call)
// and the place (the pin and the signboard photo), then approves. Approving makes the shop, and the asking phone
// picks up its owner key the next time it checks, so the shopkeeper never types anything.

// For now every request is accepted at once (the pitch says the team checks it; set SS_AUTO_APPROVE=off to need /team).
const AUTO = process.env.SS_AUTO_APPROVE !== 'off';

export const CATEGORIES = ['kirana', 'medical', 'hardware', 'electrical', 'agri', 'utensils', 'bakery', 'stationery', 'general'];
const PHOTO_MAX = 600_000; // a compressed signboard photo is ~60-150 KB as a data URL

const clean = (v, n = 80) => (v == null ? null : String(v).replace(/\s+/g, ' ').trim().slice(0, n) || null);

/** Shopkeeper: ask to add a shop. Returns {id, ticket}; the phone keeps both to check later. */
export async function createRequest(b = {}) {
  const phone = String(b.phone || '').replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
  need(/^[6-9]\d{9}$/.test(phone), 'Phone number should be 10 digits');
  const lat = Number(b.lat), lng = Number(b.lng);
  need(isFinite(lat) && isFinite(lng) && lat > 6 && lat < 37 && lng > 68 && lng < 98, 'Shop location needed');
  const name = clean(b.name), name_kn = clean(b.name_kn);
  need(name || name_kn, 'Shop name needed');
  const category = CATEGORIES.includes(b.category) ? b.category : 'kirana';
  const photo = typeof b.photo === 'string' && b.photo.startsWith('data:image/') ? b.photo : null;
  need(!photo || photo.length < PHOTO_MAX, 'Photo too big');
  const device = clean(b.device, 80);

  // one open request per phone number and per device: asking again replaces the old one
  const open = await select(`ss_shop_requests?status=eq.waiting&or=(phone.eq.${phone}${device ? `,device.eq.${encodeURIComponent(device)}` : ''})&select=id`);
  if (open.length) await update(`ss_shop_requests?id=in.(${open.map((r) => r.id).join(',')})`, { status: 'cancelled', decided_at: new Date().toISOString(), note: 'asked again' });

  const ticket = randomBytes(24).toString('base64url');
  const [row] = await insert('ss_shop_requests', [{
    name: name || name_kn, name_kn, category, phone, lat, lng,
    accuracy_m: isFinite(Number(b.accuracy)) ? Math.round(Number(b.accuracy)) : null,
    landmark: clean(b.landmark), landmark_kn: clean(b.landmark_kn),
    photo, device, ticket_hash: sha(`req:${ticket}`),
  }]);
  if (AUTO) await approveRequest(row.id, { note: 'auto' });
  return { id: row.id, ticket };
}

async function byTicket(id, ticket) {
  need(uuidRe.test(String(id)), 'Bad request id');
  const [r] = await select(`ss_shop_requests?id=eq.${id}&select=id,status,name,name_kn,category,phone,lat,lng,shop_id,handed_over_at,note,ticket_hash,device,created_at`);
  if (!r) throw new BadRequest('Request not found');
  const a = Buffer.from(sha(`req:${ticket || ''}`)), b = Buffer.from(r.ticket_hash);
  if (a.length !== b.length || !timingSafeEqual(a, b)) { const e = new Error('Not your request'); e.status = 401; throw e; }
  return r;
}

/** Shopkeeper: how is my request? Once approved, the first check hands this phone the owner key (only once). */
export async function requestStatus(id, ticket) {
  let r = await byTicket(id, ticket);
  // a request made before auto-accept was turned on: accept it the first time its phone checks
  if (AUTO && r.status === 'waiting') { await approveRequest(r.id, { note: 'auto' }); r = await byTicket(id, ticket); }
  const base = { id: r.id, status: r.status, name: r.name, name_kn: r.name_kn, phone: r.phone, note: r.note, created_at: r.created_at };
  if (r.status !== 'approved' || !r.shop_id) return base;
  const [s] = await select(`ss_shops?id=eq.${r.shop_id}&select=id,slug`);
  if (!s) return { ...base, status: 'rejected' };
  if (r.handed_over_at) return { ...base, shop_id: s.id, slug: s.slug, handed: true };
  // mark first, so two checks at once cannot both get a key
  const marked = await update(`ss_shop_requests?id=eq.${r.id}&handed_over_at=is.null`, { handed_over_at: new Date().toISOString() });
  if (!marked.length) return { ...base, shop_id: s.id, slug: s.slug, handed: true };
  return { ...base, shop_id: s.id, slug: s.slug, key: await addKey(s.id, r.device) };
}

/** Shopkeeper: take back a request that is still waiting. */
export async function cancelRequest(id, ticket) {
  const r = await byTicket(id, ticket);
  if (r.status === 'waiting') await update(`ss_shop_requests?id=eq.${r.id}`, { status: 'cancelled', decided_at: new Date().toISOString() });
  return { ok: true };
}

// ---------------------------------------------------------------- team

/** Team only: the request header must carry SS_TEAM_KEY. */
export function teamOnly(req) {
  const want = process.env.SS_TEAM_KEY || '';
  if (want.length < 6) { const e = new Error('Team page is not set up (SS_TEAM_KEY missing)'); e.status = 403; throw e; }
  const h = (s) => createHash('sha256').update(String(s)).digest();
  if (!timingSafeEqual(h(req.headers.get('x-team-key') || ''), h(want))) { const e = new Error('Wrong team password'); e.status = 401; e.code = 'team'; throw e; }
}

export async function listRequests({ status = 'waiting' } = {}) {
  const st = ['waiting', 'approved', 'rejected', 'cancelled'].includes(status) ? status : 'waiting';
  const rows = await select(`ss_shop_requests?status=eq.${st}&order=created_at.desc&limit=50&select=id,status,name,name_kn,category,phone,lat,lng,accuracy_m,landmark,landmark_kn,photo,device,shop_id,handed_over_at,note,created_at,decided_at`);
  // shops already within 250 m: the same shop asking twice, or a shop we already have
  return Promise.all(rows.map(async (r) => {
    let near = [];
    try {
      near = (await rpc('ss_shops_near', { p_lat: r.lat, p_lng: r.lng, p_radius: 250 }))
        .slice(0, 5).map((s) => ({ name: s.name, name_kn: s.name_kn, slug: s.slug, dist_m: Math.round(s.dist_m ?? s.distance_m ?? 0) }));
    } catch {}
    return { ...r, near };
  }));
}

async function freeSlug(name) {
  const base = String(name || 'shop').toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'shop';
  const taken = new Set((await select(`ss_shops?slug=like.${encodeURIComponent(base)}*&select=slug`)).map((s) => s.slug));
  if (!taken.has(base)) return base;
  for (let i = 2; i < 500; i++) if (!taken.has(`${base}-${i}`)) return `${base}-${i}`;
  return `${base}-${randomBytes(3).toString('hex')}`;
}

/** Team: approve (optionally fixing the name, place or type first). Makes the shop; returns it with a 4-digit code
 *  for the rare case the owner wants to open it on a different phone. */
export async function approveRequest(id, edits = {}) {
  need(uuidRe.test(String(id)), 'Bad request id');
  const [r] = await select(`ss_shop_requests?id=eq.${id}&select=*`);
  if (!r) throw new BadRequest('Request not found');
  need(r.status === 'waiting', `This request is already ${r.status}`);
  const name = clean(edits.name) || r.name, name_kn = clean(edits.name_kn) || r.name_kn;
  const lat = isFinite(Number(edits.lat)) ? Number(edits.lat) : r.lat, lng = isFinite(Number(edits.lng)) ? Number(edits.lng) : r.lng;
  const category = CATEGORIES.includes(edits.category) ? edits.category : r.category;
  const code = newCode();
  const [shop] = await insert('ss_shops', [{
    slug: await freeSlug(name), name, name_kn, category, phone: r.phone,
    landmark: clean(edits.landmark) || r.landmark, landmark_kn: clean(edits.landmark_kn) || r.landmark_kn,
    village: clean(edits.village), village_kn: clean(edits.village_kn),
    lat, lng, photo_url: r.photo, is_demo: false, created_via: 'request',
  }]);
  await update(`ss_shops?id=eq.${shop.id}`, { code_hash: sha(`${shop.id}:${code}`), code_fails: 0, code_locked_until: null });
  await update(`ss_shop_requests?id=eq.${r.id}`, { status: 'approved', shop_id: shop.id, decided_at: new Date().toISOString(), note: clean(edits.note, 200) });
  return { shop: { id: shop.id, slug: shop.slug, name: shop.name, name_kn: shop.name_kn }, code };
}

export async function rejectRequest(id, note) {
  need(uuidRe.test(String(id)), 'Bad request id');
  const done = await update(`ss_shop_requests?id=eq.${id}&status=eq.waiting`, { status: 'rejected', note: clean(note, 200), decided_at: new Date().toISOString() });
  need(done.length, 'This request is not waiting');
  return { ok: true };
}
