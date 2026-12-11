import { rpc, uuidRe } from '@/lib/server/db';
import { json, route, need } from '@/lib/server/http';

// POST /api/ask {item_id, lat, lng, device} -> join or open a request; returns shops that will see it
export const POST = route(async (req) => {
  const b = await req.json();
  need(uuidRe.test(b.item_id || ''), 'item_id needed');
  need(b.device, 'device needed');
  const res = await rpc('ss_ask_shops', { p_item: b.item_id, p_lat: b.lat, p_lng: b.lng, p_device: String(b.device).slice(0, 64) });
  const shops = await rpc('ss_shops_near', { p_lat: b.lat, p_lng: b.lng, p_radius: 10000 });
  return json({ ...res, shops: shops.map((s) => ({ id: s.id, name: s.name, name_kn: s.name_kn, lat: s.lat, lng: s.lng, category: s.category })) });
});
