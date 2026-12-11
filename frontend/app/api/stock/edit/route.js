import { owns } from '@/lib/server/owner';
import { insert, select, update, uuidRe } from '@/lib/server/db';
import { json, route, need } from '@/lib/server/http';

const num = (v) => (v === null || v === '' ? null : Number(v));
// POST /api/stock/edit {shop_id, item_id, price?, mrp?, per_kg?, piece_kg?, cost_price?, low_level?, photo?}  (no stock movement)
// per_kg set = sold by weight (the piece is weighed, billed at per_kg x kg); per_kg null = back to a fixed price.
// price and mrp are public (ss_stock); cost price, alert level and photo are private (ss_stock_private).
export const POST = route(async (req) => {
  const b = await req.json();
  await owns(req, b.shop_id); // only a phone linked to this shop
  need(uuidRe.test(b.shop_id || '') && uuidRe.test(b.item_id || ''), 'shop_id and item_id needed');
  const pub = {}, priv = {};
  for (const f of ['price', 'mrp', 'per_kg', 'piece_kg', 'cost_price', 'low_level']) if (f in b) {
    const v = num(b[f]); need(v === null || (isFinite(v) && v >= 0), `Bad ${f}`);
    need(!['per_kg', 'piece_kg'].includes(f) || v === null || v > 0, `Bad ${f}`);
    (['price', 'mrp', 'per_kg', 'piece_kg'].includes(f) ? pub : priv)[f] = v;
  }
  if (b.photo) { need(/^data:image\/(jpeg|webp|png);base64,/.test(b.photo) && b.photo.length < 160000, 'Photo too big'); priv.photo_url = b.photo; }
  need(Object.keys(pub).length || Object.keys(priv).length, 'Nothing to change');
  const [st] = await select(`ss_stock?shop_id=eq.${b.shop_id}&item_id=eq.${b.item_id}&select=item_id`);
  need(st, 'Item not in this shop');
  if (Object.keys(pub).length) await update(`ss_stock?shop_id=eq.${b.shop_id}&item_id=eq.${b.item_id}`, { ...pub, updated_at: new Date().toISOString() });
  if (Object.keys(priv).length) await insert('ss_stock_private', [{ shop_id: b.shop_id, item_id: b.item_id, ...priv, updated_at: new Date().toISOString() }], { upsert: true, onConflict: 'shop_id,item_id', returning: false });
  return json({ ok: true });
});
