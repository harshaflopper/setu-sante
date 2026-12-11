import { ownShop } from '@/lib/server/owner';
import { rpc, select } from '@/lib/server/db';
import { getShop } from '@/lib/server/shop';
import { json, route } from '@/lib/server/http';
import { catalog } from '@/lib/server/catalog';
import { sellsCategory } from '@/lib/places';

// GET /api/shop/:id/attention -> "needs you now": the few things worth the shopkeeper's next minute.
// Order: people asking for what you don't have -> running out -> expiring -> keep-it requests -> stock to check -> udhaar due
export const GET = route(async (req, { params }) => {
  const shop = await ownShop(req, params.id);
  const [today, inv, demand, expiring, due, reservations, cats, todayDemand] = await Promise.all([
    rpc('ss_shop_today', { p_shop: shop.id }),
    rpc('ss_inventory', { p_shop: shop.id }),
    rpc('ss_demand', { p_shop: shop.id, p_radius: 5000, p_days: 7 }),
    rpc('ss_expiring', { p_shop: shop.id, p_days: 20 }),
    rpc('ss_reminders_due', { p_shop: shop.id }),
    select(`ss_reservations?shop_id=eq.${shop.id}&status=eq.pending&order=created_at.desc&limit=5&select=id,qty,customer_name,created_at,expires_at,item:ss_items(id,name,name_kn,unit)`),
    catalog(),
    rpc('ss_demand', { p_shop: shop.id, p_radius: 5000, p_days: 1 }),
  ]);
  const cat = Object.fromEntries(cats.map((i) => [i.id, i.category]));
  const icon = Object.fromEntries(cats.map((i) => [i.id, i.icon]));
  const cards = [];

  for (const d of demand.filter((d) => Number(d.have_qty) <= 0 && sellsCategory(shop.category, cat[d.item_id])).slice(0, 3)) {
    const people = Number(d.not_found) + Number(d.asks);
    if (people < 1) continue;
    cards.push({ kind: 'asking', item_id: d.item_id, name: d.name, name_kn: d.name_kn, unit: d.unit, icon: icon[d.item_id] || null, people, asks: Number(d.asks), last_at: d.last_at });
  }
  for (const r of reservations) cards.push({ kind: 'keep', id: r.id, item_id: r.item.id, name: r.item.name, name_kn: r.item.name_kn, unit: r.item.unit, qty: Number(r.qty), customer: r.customer_name, at: r.created_at });

  const num = (v) => (v == null ? null : Number(v));
  const running = inv
    .filter((i) => Number(i.qty) > 0 && ((num(i.days_left) != null && num(i.days_left) <= 3) || (num(i.low_level) != null && Number(i.qty) <= num(i.low_level))))
    .sort((a, b) => (num(a.days_left) ?? 99) - (num(b.days_left) ?? 99)).slice(0, 4);
  for (const i of running) cards.push({ kind: 'running_out', item_id: i.item_id, name: i.name, name_kn: i.name_kn, unit: i.unit, qty: Number(i.qty), days_left: num(i.days_left), has_photo: i.has_photo });
  const out = inv.filter((i) => Number(i.qty) <= 0 && Number(i.per_day) > 0).slice(0, 2);
  for (const i of out) cards.push({ kind: 'finished', item_id: i.item_id, name: i.name, name_kn: i.name_kn, unit: i.unit, per_day: Number(i.per_day), has_photo: i.has_photo });

  const unitOf = Object.fromEntries(inv.map((i) => [i.item_id, i]));
  for (const e of expiring.slice(0, 3)) cards.push({ kind: 'expiring', item_id: e.item_id, name: e.name, name_kn: e.name_kn, unit: unitOf[e.item_id]?.unit, qty: Number(e.qty), expiry: e.expiry, days_left: e.days_left, has_photo: unitOf[e.item_id]?.has_photo });

  // stock pulse: oldest-confirmed items that still sell or that people search for; ask "still have it?"
  const check = inv.filter((i) => Number(i.qty) > 0 && Number(i.confidence) < 0.75)
    .sort((a, b) => Number(a.confidence) - Number(b.confidence)).slice(0, 3);
  for (const i of check) cards.push({ kind: 'check', item_id: i.item_id, name: i.name, name_kn: i.name_kn, unit: i.unit, qty: Number(i.qty), confidence: Number(i.confidence), confirmed_at: i.confirmed_at, has_photo: i.has_photo });

  if (due.length) cards.push({ kind: 'udhaar', people: due.length, amount: due.reduce((s, d) => s + Number(d.balance), 0), top: due.slice(0, 3).map((d) => ({ name: d.name, balance: Number(d.balance) })) });

  for (const c of cards) if (c.item_id && !c.icon) c.icon = icon[c.item_id] || null;

  const stock = {
    items: inv.filter((i) => Number(i.qty) > 0).length,
    value: Math.round(inv.reduce((s, i) => s + Math.max(0, Number(i.qty)) * Number(i.cost_price ?? i.price ?? 0), 0)),
    photos: inv.filter((i) => i.has_photo).length,
  };
  const area = {
    searches: todayDemand.reduce((s, d) => s + Number(d.searches), 0),
    missing: todayDemand.filter((d) => Number(d.have_qty) <= 0).reduce((s, d) => s + Number(d.searches), 0),
    // what people within 5 km searched this week, and whether this shop has it: the data loop on the home screen
    top: demand.filter((d) => Number(d.have_qty) > 0 || sellsCategory(shop.category, cat[d.item_id]))
      .sort((x, y) => Number(y.searches) - Number(x.searches)).slice(0, 4)
      .map((d) => ({ item_id: d.item_id, name: d.name, name_kn: d.name_kn, icon: icon[d.item_id] || null, searches: Number(d.searches), have: Number(d.have_qty) > 0 })),
  };
  return json({ shop, today, cards, stock, area });
});
