import { owns } from '@/lib/server/owner';
import { select, update, uuidRe } from '@/lib/server/db';
import { json, route, need } from '@/lib/server/http';

// POST /api/khata/customer {shop_id, customer_id, phone?, reminders?, name?, note?, promise_on?}
export const POST = route(async (req) => {
  const b = await req.json();
  await owns(req, b.shop_id); // only a phone linked to this shop
  need(uuidRe.test(b.shop_id || '') && uuidRe.test(b.customer_id || ''), 'shop_id and customer_id needed');
  const patch = {};
  if ('phone' in b) {
    const d = String(b.phone || '').replace(/\D/g, '').slice(-10);
    need(!b.phone || d.length === 10, 'Phone number must have 10 digits');
    if (d) {
      const [other] = await select(`ss_customers?shop_id=eq.${b.shop_id}&phone=eq.${d}&id=neq.${b.customer_id}&select=name`);
      need(!other, `This number is already saved for ${other?.name}`);
    }
    patch.phone = d || null;
  }
  if ('reminders' in b) patch.reminders = Boolean(b.reminders);
  if ('note' in b) patch.note = b.note ? String(b.note).trim().slice(0, 40) : null;
  if ('promise_on' in b) { need(!b.promise_on || /^\d{4}-\d{2}-\d{2}$/.test(b.promise_on), 'Bad date'); patch.promise_on = b.promise_on || null; }
  if (b.name) patch.name = String(b.name).trim().slice(0, 40);
  need(Object.keys(patch).length, 'Nothing to change');
  const [c] = await update(`ss_customers?id=eq.${b.customer_id}&shop_id=eq.${b.shop_id}`, patch);
  need(c, 'Customer not found');
  return json(c);
});
