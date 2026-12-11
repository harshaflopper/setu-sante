import { ownShop } from '@/lib/server/owner';
import { rpc, select } from '@/lib/server/db';
import { getShop } from '@/lib/server/shop';
import { json, route } from '@/lib/server/http';
import { weighed } from '@/lib/server/weight';

/**
 * GET /api/shop/:id/calc -> what the calculator bill needs, learned only from this shop's own bills:
 *   items     the shop's priced items
 *   together  item -> the items most often in the same bill, as a share of that item's bills (0..1)
 *   hour      item -> bills per hour of the day (24 numbers), to rank by "what sells now"
 *   usual_qty item -> the amount it usually sells in
 *   people    khata people with their usual items and the money they usually get off
 */
export const GET = route(async (req, { params }) => {
  const shop = await ownShop(req, params.id);
  const since = new Date(Date.now() - 60 * 86400e3).toISOString();
  const [inv, bills, people, wt] = await Promise.all([
    rpc('ss_inventory', { p_shop: shop.id }),
    select(`ss_sales?shop_id=eq.${shop.id}&created_at=gte.${since}&select=customer_id,discount,total,created_at,ss_sale_lines(item_id,qty)&order=created_at.desc&limit=1000`),
    select(`ss_customers?shop_id=eq.${shop.id}&select=id,name,phone,balance&order=name`),
    weighed(shop.id),
  ]);

  const items = inv.filter((i) => Number(i.price) > 0 || wt[i.item_id]).map((i) => ({
    item_id: i.item_id, name: i.name, name_kn: i.name_kn, category: i.category, unit: i.unit, icon: i.icon,
    price: Number(i.price) || 0, qty: Number(i.qty), has_photo: !!i.has_photo, ...(wt[i.item_id] || {}),
  }));

  const count = {}, pair = {}, hour = {}, byCust = {}, qtys = {};
  for (const b of bills) {
    const ids = [...new Set((b.ss_sale_lines || []).map((l) => l.item_id).filter(Boolean))];
    for (const l of b.ss_sale_lines || []) if (l.item_id) { const m = (qtys[l.item_id] ||= {}); m[l.qty] = (m[l.qty] || 0) + 1; }
    const h = Number(new Date(new Date(b.created_at).getTime() + 5.5 * 3600e3).toISOString().slice(11, 13)); // IST hour
    for (const a of ids) {
      count[a] = (count[a] || 0) + 1;
      (hour[a] ||= Array(24).fill(0))[h]++;
      for (const o of ids) if (o !== a) { (pair[a] ||= {}); pair[a][o] = (pair[a][o] || 0) + 1; }
    }
    if (b.customer_id) {
      const c = (byCust[b.customer_id] ||= { bills: 0, items: {}, disc: [] });
      c.bills++;
      for (const a of ids) c.items[a] = (c.items[a] || 0) + 1;
      if (c.disc.length < 6) c.disc.push(Number(b.discount) || 0);
    }
  }
  // keep the 8 strongest partners per item, as "of the bills with A, how many also had B"
  const together = {};
  for (const [a, m] of Object.entries(pair)) {
    together[a] = Object.fromEntries(Object.entries(m).sort((x, y) => y[1] - x[1]).slice(0, 8).map(([o, n]) => [o, +(n / count[a]).toFixed(3)]));
  }
  const pop = count;
  // the amount each item usually goes in (100 g of tea, 1 packet of milk), for one-tap suggestions
  const usualQty = Object.fromEntries(Object.entries(qtys).map(([a, m]) => [a, Number(Object.entries(m).sort((x, y) => y[1] - x[1])[0][0])]));

  return json({
    items, together, hour, pop, usual_qty: usualQty,
    people: people.map((p) => {
      const c = byCust[p.id];
      // money off only counts as "usual" when most of their recent bills had it; small, changing amounts are round-offs
      const d = c ? c.disc.filter((x) => x > 0).sort((x, y) => x - y) : [];
      const most = d.length >= Math.max(2, Math.ceil((c?.disc.length || 0) / 2));
      const roundOff = most && d.every((x) => x < 10) && new Set(d).size > 1;
      const usual = most && !roundOff ? Math.round(d[Math.floor(d.length / 2)]) : 0;
      return {
        id: p.id, name: p.name, balance: Number(p.balance), has_phone: !!p.phone,
        usual_items: c ? Object.entries(c.items).sort((x, y) => y[1] - x[1]).slice(0, 6).map(([a]) => a) : [],
        usual_off: usual, round_off: roundOff,
      };
    }),
  });
});
