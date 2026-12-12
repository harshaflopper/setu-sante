import { rpc, select, insert, uuidRe } from '@/lib/server/db';
import { json, route, need } from '@/lib/server/http';
import { weighedAcross } from '@/lib/server/weight';
import { ITEM_SHOPS } from '@/lib/places';

// GET /api/search?q=sugar&lat=..&lng=..&device=..&item=<uuid>&log=1
export const GET = route(async (req) => {
  const p = req.nextUrl.searchParams;
  const lat = Number(p.get('lat')), lng = Number(p.get('lng'));
  need(isFinite(lat) && isFinite(lng), 'lat and lng needed');
  const q = (p.get('q') || '').trim();
  let itemId = p.get('item');
  let matches = [];
  if (!itemId) {
    need(q.length > 0, 'Type what you need');
    matches = await rpc('ss_match_items', { q, lim: 6 });
    if (matches[0] && matches[0].score >= 0.45) itemId = matches[0].id;
    // a general word ("ಉಪ್ಪು", "salt") that names an item nobody keeps: go to a close match a shop really has (Tata Salt)
    const close = matches.filter((m) => m.score >= 0.6 && m.category === matches[0]?.category);
    if (itemId && close.length > 1) {
      const ids = close.map((m) => m.id).join(',');
      const have = new Set((await select(`ss_stock?item_id=in.(${ids})&qty=gt.0&select=item_id`)).map((r) => r.item_id));
      if (!have.has(itemId)) itemId = close.find((m) => have.has(m.id))?.id || itemId;
    }
  }
  if (!itemId || !uuidRe.test(itemId)) return json({ item: null, matches, shops: [], request: null });

  const [[item], found, reqs, wt, all] = await Promise.all([
    select(`ss_items?id=eq.${itemId}&select=id,slug,name,name_kn,unit,category,icon,mrp`),
    rpc('ss_search_nearby', { p_item: itemId, p_lat: lat, p_lng: lng, p_radius: 15000 }),
    select(`ss_requests?item_id=eq.${itemId}&status=eq.open&select=id,asks,lat,lng,created_at`),
    weighedAcross(itemId),
    select('ss_shops?select=id,slug,name,name_kn,category,landmark,landmark_kn,lat,lng,opens,closes,phone'),
  ]);
  const shops = found.map((s) => (wt[s.shop_id] && s.price != null ? { ...s, price: wt[s.shop_id].per_kg, price_unit: 'kg', piece_kg: wt[s.shop_id].piece_kg } : s));
  const near = reqs
    .map((r) => ({ ...r, d: Math.hypot((r.lat - lat) * 111000, (r.lng - lng) * 108000) }))
    .filter((r) => r.d < 3000)
    .sort((a, b) => a.d - b.d)[0] || null;

  // Shops of the kind that normally sell this, that have not put their stock on Setu Santhe yet: shown as "stock not confirmed"
  const kinds = ITEM_SHOPS[item?.category] || [];
  const have = new Set(shops.map((x) => x.shop_id));
  const likely = shops.length >= 3 ? [] : all
    .filter((x) => kinds.includes(x.category) && !have.has(x.id) && x.lat != null)
    .map((x) => ({ ...x, distance_m: Math.round(Math.hypot((x.lat - lat) * 111000, (x.lng - lng) * 108000)) }))
    .filter((x) => x.distance_m < 15000)
    .sort((a, b) => a.distance_m - b.distance_m).slice(0, 3);

  if (p.get('log') !== '0') {
    insert('ss_searches', [{ device_id: p.get('device') || null, query: q || item?.name || '', item_id: itemId, lat, lng,
      found: shops.length > 0, shops_found: shops.length }], { returning: false }).catch(() => {});
  }
  return json({ item, matches, shops, likely, request: near ? { id: near.id, asks: near.asks } : null });
});
