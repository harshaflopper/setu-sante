import { owns } from '@/lib/server/owner';
import { rpc, select, uuidRe } from '@/lib/server/db';
import { json, route, need } from '@/lib/server/http';

// POST /api/sale {shop_id, payment_mode, customer_name, customer_id?, discount?, source, lines:[{item_id,name,qty,unit,rate}]}
export const POST = route(async (req) => {
  const b = await req.json();
  await owns(req, b.shop_id); // only a phone linked to this shop
  need(uuidRe.test(b.shop_id || ''), 'shop_id needed');
  const lines = (b.lines || []).filter((l) => Number(l.qty) > 0).map((l) => ({
    item_id: l.item_id && uuidRe.test(l.item_id) ? l.item_id : null, name: String(l.name || 'Item').slice(0, 80),
    qty: Number(l.qty), unit: l.unit || 'pc', rate: Math.max(0, Number(l.rate) || 0), gst_rate: Number(l.gst_rate) || 0,
  }));
  need(lines.length, 'The bill has no items');
  need(['cash', 'upi', 'khata'].includes(b.payment_mode), 'Choose cash, UPI or khata');
  if (b.payment_mode === 'khata') need(String(b.customer_name || '').trim(), 'Khata needs the customer name');
  const sale = await rpc('ss_commit_sale', { p: { shop_id: b.shop_id, payment_mode: b.payment_mode,
    customer_name: b.customer_name || '', customer_id: b.customer_id && uuidRe.test(b.customer_id) ? b.customer_id : '',
    discount: Math.max(0, Number(b.discount) || 0),
    source: ['chit', 'voice', 'manual', 'quick'].includes(b.source) ? b.source : 'manual', lines } });
  const ids = lines.map((l) => l.item_id).filter(Boolean);
  const stock = ids.length ? await select(`ss_stock?shop_id=eq.${b.shop_id}&item_id=in.(${ids.join(',')})&select=item_id,qty`) : [];
  return json({ sale, stock });
});
