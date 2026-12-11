import { owns } from '@/lib/server/owner';
import { rpc, uuidRe } from '@/lib/server/db';
import { json, route, need } from '@/lib/server/http';

// POST /api/khata {shop_id, customer_id?, name?, phone?, amount, kind:'credit'|'payment'|'phone', note?}
// Finds the person by id, then phone, then name (new person if none), and writes one line.
export const POST = route(async (req) => {
  const b = await req.json();
  await owns(req, b.shop_id); // only a phone linked to this shop
  need(uuidRe.test(b.shop_id || ''), 'shop_id needed');
  // kind 'phone': only save the person's number (new person if needed), no money line
  const amt = b.kind === 'phone' ? 0 : Math.abs(Number(b.amount));
  need(b.kind === 'phone' ? String(b.phone || '').replace(/\D/g, '').length >= 10 : amt > 0 && amt < 1e7, b.kind === 'phone' ? 'Phone number needed' : 'Amount needed');
  need(b.customer_id ? uuidRe.test(b.customer_id) : String(b.name || '').trim() || b.phone, 'Customer name needed');
  return json(await rpc('ss_khata_add', {
    p_shop: b.shop_id, p_customer: b.customer_id || null, p_name: b.name ? String(b.name).slice(0, 40) : null,
    p_phone: b.phone ? String(b.phone).slice(0, 20) : null, p_amount: b.kind === 'payment' ? -amt : amt, p_note: b.note ? String(b.note).slice(0, 80) : null,
  }));
});
