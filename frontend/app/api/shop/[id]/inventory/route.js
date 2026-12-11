import { ownShop } from '@/lib/server/owner';
import { rpc } from '@/lib/server/db';
import { json, route } from '@/lib/server/http';
import { weighed } from '@/lib/server/weight';

// GET /api/shop/:id/inventory -> { items, wanted }
//   items : every stocked item with days-left, confidence, expiry, and what the shopkeeper would otherwise
//           have to remember: sold in 7 / 30 days, last sold, how many people nearby looked for it
//   wanted: things people within 3 km looked for in 14 days that this shop does not keep
export const GET = route(async (req, { params }) => {
  const shop = await ownShop(req, params.id);
  const [rows, wt, sig] = await Promise.all([rpc('ss_inventory', { p_shop: shop.id }), weighed(shop.id), rpc('ss_shelf_signals', { p_shop: shop.id }).catch(() => [])]);
  const by = new Map(sig.map((s) => [s.item_id, s]));
  const items = rows.map((r) => {
    const s = by.get(r.item_id);
    return { ...r, per_kg: wt[r.item_id]?.per_kg ?? null, piece_kg: wt[r.item_id]?.piece_kg ?? null, qty: Number(r.qty), price: r.price == null ? null : Number(r.price),
      cost_price: r.cost_price == null ? null : Number(r.cost_price), mrp: r.mrp == null ? null : Number(r.mrp),
      low_level: r.low_level == null ? null : Number(r.low_level), per_day: Number(r.per_day),
      days_left: r.days_left == null ? null : Number(r.days_left), confidence: Number(r.confidence),
      sold_7: Number(s?.sold_7 || 0), sold_30: Number(s?.sold_30 || 0), last_sold: s?.last_sold || null, asked: s?.asked_14 || 0 };
  });
  const wanted = sig.filter((s) => !s.stocked && s.asked_14 > 0).sort((a, b) => b.asked_14 - a.asked_14).slice(0, 8)
    .map((s) => ({ item_id: s.item_id, name: s.name, name_kn: s.name_kn, asked: s.asked_14 }));
  return json({ items, wanted });
});
