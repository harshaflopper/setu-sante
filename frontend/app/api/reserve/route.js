import { rpc, select, uuidRe } from '@/lib/server/db';
import { json, route, need } from '@/lib/server/http';

// POST /api/reserve {shop_id, item_id, qty, device, name}
export const POST = route(async (req) => {
  const b = await req.json();
  need(uuidRe.test(b.shop_id || '') && uuidRe.test(b.item_id || ''), 'shop and item needed');
  need(b.device, 'device needed');
  const id = await rpc('ss_reserve', { p_shop: b.shop_id, p_item: b.item_id, p_qty: Number(b.qty) || 1,
    p_device: String(b.device).slice(0, 64), p_name: String(b.name || '').slice(0, 40) });
  const [row] = await select(`ss_reservations?id=eq.${id}&select=*`);
  return json(row);
});
