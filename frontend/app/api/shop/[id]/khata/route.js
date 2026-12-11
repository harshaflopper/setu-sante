import { ownShop } from '@/lib/server/owner';
import { rpc, select, uuidRe } from '@/lib/server/db';
import { getShop } from '@/lib/server/shop';
import { smsLive } from '@/lib/server/sms';
import { json, route } from '@/lib/server/http';

const num = (v) => Number(v || 0);
// GET /api/shop/:id/khata            -> {summary, people, due, sms_live}
// GET /api/shop/:id/khata?customer=  -> {customer, entries, reminders}
export const GET = route(async (req, { params }) => {
  const shop = await ownShop(req, params.id);
  const c = req.nextUrl.searchParams.get('customer');
  if (c && uuidRe.test(c)) {
    const [[customer], entries, reminders] = await Promise.all([
      select(`ss_customers?id=eq.${c}&shop_id=eq.${shop.id}&select=id,name,phone,balance,reminders,last_reminded_at,created_at,note,promise_on`),
      select(`ss_khata_entries?customer_id=eq.${c}&shop_id=eq.${shop.id}&order=created_at.desc&limit=80&select=id,amount,note,created_at,sale_id`),
      select(`ss_reminders?customer_id=eq.${c}&shop_id=eq.${shop.id}&order=created_at.desc&limit=20&select=id,amount,status,kind,body,created_at,error`),
    ]);
    return json({ customer: customer && { ...customer, balance: num(customer.balance) }, entries: entries.map((e) => ({ ...e, amount: num(e.amount) })), reminders });
  }
  const [summary, people, due, extra] = await Promise.all([
    rpc('ss_khata_summary', { p_shop: shop.id }),
    rpc('ss_khata_people', { p_shop: shop.id }),
    rpc('ss_reminders_due', { p_shop: shop.id }),
    select(`ss_customers?shop_id=eq.${shop.id}&select=id,note,promise_on`),
  ]);
  const ex = new Map(extra.map((x) => [x.id, x]));
  return json({
    summary, sms_live: smsLive(),
    people: people.map((p) => ({ ...p, balance: num(p.balance), entries: num(p.entries), note: ex.get(p.id)?.note || null, promise_on: ex.get(p.id)?.promise_on || null })),
    due: due.map((d) => ({ ...d, balance: num(d.balance) })),
  });
});
