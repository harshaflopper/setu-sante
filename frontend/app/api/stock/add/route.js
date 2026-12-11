import { owns } from '@/lib/server/owner';
import { rpc, uuidRe } from '@/lib/server/db';
import { invalidateCatalog } from '@/lib/server/catalog';
import { json, route, need } from '@/lib/server/http';

const photoOk = (p) => typeof p === 'string' && /^data:image\/(jpeg|webp|png);base64,/.test(p) && p.length < 160000;
const num = (v) => (v === null || v === undefined || v === '' || !isFinite(Number(v)) ? undefined : Number(v));

// POST /api/stock/add {shop_id, source:'photo'|'voice'|'bill', supplier?, lines:[{item_id? | new_item:{...}, qty, unit,
//   price, cost_price, mrp, expiry, low_level, photo?: small JPEG dataURL}]}
export const POST = route(async (req) => {
  const b = await req.json();
  await owns(req, b.shop_id); // only a phone linked to this shop
  need(uuidRe.test(b.shop_id || ''), 'shop_id needed');
  const lines = (b.lines || []).map((l) => {
    const photo = photoOk(l.photo) ? l.photo : undefined;
    const out = {
      item_id: uuidRe.test(l.item_id || '') ? l.item_id : undefined,
      qty: num(l.qty) ?? 0, unit: l.unit || undefined, mode: l.mode === 'set' ? 'set' : 'add',
      price: num(l.price), cost_price: num(l.cost_price), mrp: num(l.mrp), low_level: num(l.low_level),
      expiry: /^\d{4}-\d{2}-\d{2}$/.test(l.expiry || '') ? l.expiry : undefined,
      photo_url: photo,
    };
    if (!out.item_id) {
      const n = l.new_item || {};
      need(n.name && String(n.name).trim().length > 1, 'A new item needs a name');
      out.new_item = {
        name: String(n.name).trim().slice(0, 80), name_kn: n.name_kn ? String(n.name_kn).slice(0, 80) : null,
        category: n.category || 'general', unit: n.unit || l.unit || 'pc', brand: n.brand || null, size: n.size || null,
        aliases: (n.aliases || []).map(String).slice(0, 8), photo_url: photo, icon: n.icon || null,
      };
    }
    return out;
  }).filter((l) => l.qty > 0 || l.mode === 'set');
  need(lines.length, 'Nothing to add: say how many');
  const res = await rpc('ss_add_stock', { p: { shop_id: b.shop_id, source: b.source || 'photo', supplier: b.supplier || null, lines } });
  if (lines.some((l) => l.new_item)) invalidateCatalog();
  return json(res);
});
