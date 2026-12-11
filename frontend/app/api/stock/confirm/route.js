import { owns } from '@/lib/server/owner';
import { rpc, uuidRe } from '@/lib/server/db';
import { json, route, need } from '@/lib/server/http';

// POST /api/stock/confirm {shop_id, item_id, qty?}  "yes, still there" (qty omitted) or a fresh count; qty 0 = finished
export const POST = route(async (req) => {
  const b = await req.json();
  await owns(req, b.shop_id); // only a phone linked to this shop
  need(uuidRe.test(b.shop_id || '') && uuidRe.test(b.item_id || ''), 'shop_id and item_id needed');
  const qty = b.qty === undefined || b.qty === null ? null : Number(b.qty);
  need(qty === null || (isFinite(qty) && qty >= 0), 'Bad quantity');
  await rpc('ss_confirm_stock', { p_shop: b.shop_id, p_item: b.item_id, p_qty: qty });
  return json({ ok: true });
});
