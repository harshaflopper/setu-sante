import { ownShop } from '@/lib/server/owner';
import { rpc } from '@/lib/server/db';
import { getShop } from '@/lib/server/shop';
import { json, route } from '@/lib/server/http';

// GET /api/shop/:id/inventory -> every stocked item with days-left, confidence and expiry
export const GET = route(async (req, { params }) => {
  const shop = await ownShop(req, params.id);
  const rows = await rpc('ss_inventory', { p_shop: shop.id });
  return json(rows.map((r) => ({ ...r, qty: Number(r.qty), price: r.price == null ? null : Number(r.price),
    cost_price: r.cost_price == null ? null : Number(r.cost_price), mrp: r.mrp == null ? null : Number(r.mrp),
    low_level: r.low_level == null ? null : Number(r.low_level), per_day: Number(r.per_day),
    days_left: r.days_left == null ? null : Number(r.days_left), confidence: Number(r.confidence) })));
});
