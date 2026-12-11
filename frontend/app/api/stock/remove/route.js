import { owns } from '@/lib/server/owner';
import { remove, select, uuidRe } from '@/lib/server/db';
import { json, route, need } from '@/lib/server/http';

// POST /api/stock/remove {shop_id, item_id} -> the shop no longer keeps this item (its past bills stay as they are).
// The phone waits 5 seconds with an Undo before calling this, so a wrong tap costs nothing.
export const POST = route(async (req) => {
  const b = await req.json();
  await owns(req, b.shop_id);
  need(uuidRe.test(b.shop_id || '') && uuidRe.test(b.item_id || ''), 'shop_id and item_id needed');
  const [st] = await select(`ss_stock?shop_id=eq.${b.shop_id}&item_id=eq.${b.item_id}&select=item_id`);
  need(st, 'Item not in this shop');
  await remove(`ss_stock_private?shop_id=eq.${b.shop_id}&item_id=eq.${b.item_id}`);
  await remove(`ss_stock?shop_id=eq.${b.shop_id}&item_id=eq.${b.item_id}`);
  return json({ ok: true });
});
