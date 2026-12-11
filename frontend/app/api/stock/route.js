import { owns } from '@/lib/server/owner';
import { rpc, uuidRe } from '@/lib/server/db';
import { json, route, need } from '@/lib/server/http';

// POST /api/stock
//  {shop_id, action:'set', item_id, qty, price?}            stock check / correction
//  {shop_id, action:'in', supplier?, lines:[{item_id,qty,unit,price}]}   wholesaler bill
//  {shop_id, action:'restock', item_id, qty, price?}        demand card -> notifies everyone who asked
export const POST = route(async (req) => {
  const b = await req.json();
  await owns(req, b.shop_id); // only a phone linked to this shop
  need(uuidRe.test(b.shop_id || ''), 'shop_id needed');
  if (b.action === 'in') {
    const lines = (b.lines || []).filter((l) => uuidRe.test(l.item_id || '') && Number(l.qty) > 0);
    need(lines.length, 'No items to add');
    return json(await rpc('ss_stock_in', { p: { shop_id: b.shop_id, supplier: b.supplier || null, lines } }));
  }
  need(uuidRe.test(b.item_id || ''), 'item_id needed');
  need(isFinite(Number(b.qty)) && Number(b.qty) >= 0, 'qty needed');
  if (b.action === 'restock') {
    return json(await rpc('ss_mark_stocked', { p_shop: b.shop_id, p_item: b.item_id, p_qty: Number(b.qty), p_price: b.price ?? null }));
  }
  await rpc('ss_set_stock', { p_shop: b.shop_id, p_item: b.item_id, p_qty: Number(b.qty), p_price: b.price ?? null, p_source: b.source || 'manual' });
  return json({ ok: true });
});
