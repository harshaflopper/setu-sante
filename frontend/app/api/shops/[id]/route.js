import { select, uuidRe } from '@/lib/server/db';
import { json, route, need } from '@/lib/server/http';

// GET /api/shops/:id -> what a customer may see about one shop: where it is, when it is open, and what it has.
// No owner, UPI, cost or exact counts. Prices only when the shop chose to show them.
export const GET = route(async (_req, { params }) => {
  need(uuidRe.test(params.id), 'bad shop');
  const [shop] = await select(`ss_shops?id=eq.${params.id}&select=id,slug,name,name_kn,category,landmark,landmark_kn,village,lat,lng,phone,opens,closes,show_prices`);
  need(shop, 'Shop not found');
  const rows = await select(`ss_stock?shop_id=eq.${shop.id}&qty=gt.0&order=updated_at.desc&limit=120&select=item_id,price,updated_at,source,item:ss_items(name,name_kn,icon,unit,category)`);
  const items = rows.filter((r) => r.item).map((r) => ({
    item_id: r.item_id, name: r.item.name, name_kn: r.item.name_kn, icon: r.item.icon, unit: r.item.unit, category: r.item.category,
    price: shop.show_prices ? r.price : null, updated_at: r.updated_at, source: r.source,
  }));
  const { show_prices, ...pub } = shop;
  return json({ shop: { ...pub, prices: show_prices }, items });
});
