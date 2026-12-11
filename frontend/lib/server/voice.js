import 'server-only';
import { createHmac, timingSafeEqual } from 'crypto';
import { rpc, uuidRe } from './db';
import { NotOwner } from './owner';
import { catalog } from './catalog';
import { sellsCategory } from '@/lib/places';
import { getShop } from './shop';

// ElevenLabs voice agents (same pattern as the hospital receptionist): the phone starts a call with the agent and
// passes a short-lived signed shop token as a dynamic variable. The agent's webhook tools send that token back here,
// so a tool can only ever read the shop that started the call.

export const AGENTS = {
  helper: process.env.SS_AGENT_HELPER || 'agent_6101m9j1memnehza9h30cvtnntwp',
  news: process.env.SS_AGENT_NEWS || 'agent_8501m9j1mg7jek48a9za1xbj8h2b',
};

const KEY = () => `${process.env.SS_SERVER_KEY || ''}:voice`;
const mac = (s) => createHmac('sha256', KEY()).update(s).digest('base64url');

export function shopToken(shopId, minutes = 45) {
  const body = `${shopId}.${Math.floor(Date.now() / 1000) + minutes * 60}`;
  return `${body}.${mac(body)}`;
}

function readToken(t) {
  const [id, exp, sig] = String(t || '').split('.');
  if (!uuidRe.test(id || '') || !exp || !sig) throw new NotOwner('Bad voice token');
  const a = Buffer.from(mac(`${id}.${exp}`)), b = Buffer.from(sig);
  if (a.length !== b.length || !timingSafeEqual(a, b)) throw new NotOwner('Bad voice token');
  if (Number(exp) * 1000 < Date.now()) throw new NotOwner('Voice token expired');
  return id;
}

/** The shop token alone decides which shop a tool may read: it is signed with the server key, lasts 45 minutes, and
 * is handed only to a phone linked to that shop. Tools are read-only, so a token holder learns nothing they could not
 * already see on their own Today, Shelf and Khata screens. */
export async function voiceShop(req, body) {
  return getShop(readToken(body?.shop_token));
}

const n = (v) => (v == null ? null : Number(v));
const money = (v) => Math.round(Number(v || 0));
// spoken matching: lower-case, no spaces/dots, so "toor dal" ~ "toordal", "ಸಕ್ಕರೆ" matches itself
const norm = (s) => String(s || '').toLowerCase().replace(/[\s.\-_]/g, '');
const hit = (q, ...names) => { const x = norm(q); return x && names.some((s) => { const y = norm(s); return y && (y.includes(x) || x.includes(y)); }); };

/** Today at a glance: sales, udhaar, what people nearby asked for, what is running out or expiring. */
export async function toolShopToday(shop) {
  const [today, khata, people, inv, demand, expiring, cats] = await Promise.all([
    rpc('ss_shop_today', { p_shop: shop.id }),
    rpc('ss_khata_summary', { p_shop: shop.id }),
    rpc('ss_khata_people', { p_shop: shop.id }),
    rpc('ss_inventory', { p_shop: shop.id }),
    rpc('ss_demand', { p_shop: shop.id, p_radius: 5000, p_days: 7 }),
    rpc('ss_expiring', { p_shop: shop.id, p_days: 20 }),
    catalog(),
  ]);
  const cat = Object.fromEntries(cats.map((i) => [i.id, i.category]));
  const week = (today.week || []).map((d) => ({ day: d.day, total: money(d.total) }));
  return {
    shop: shop.name, shop_kn: shop.name_kn,
    today: { sales_rupees: money(today.sales_total), bills: today.bills || 0 },
    yesterday_sales_rupees: week.length > 1 ? week[week.length - 2].total : null,
    week_sales_rupees: week.reduce((s, d) => s + d.total, 0),
    udhaar: {
      total_rupees: money(khata.outstanding), people: khata.people,
      top: people.slice(0, 5).map((p) => ({ name: p.name, owes_rupees: money(p.balance), since: p.since?.slice(0, 10) })),
    },
    people_nearby_asked_this_week: demand
      .filter((d) => n(d.have_qty) > 0 || sellsCategory(shop.category, cat[d.item_id]))
      .sort((a, b) => n(b.searches) - n(a.searches)).slice(0, 6)
      .map((d) => ({ item: d.name, item_kn: d.name_kn, searches: n(d.searches), you_have_it: n(d.have_qty) > 0 })),
    running_out: inv.filter((i) => n(i.qty) > 0 && n(i.days_left) != null && n(i.days_left) <= 3).slice(0, 5)
      .map((i) => ({ item: i.name, item_kn: i.name_kn, left: `${n(i.qty)} ${i.unit}`, days_left: n(i.days_left) })),
    finished: inv.filter((i) => n(i.qty) <= 0 && n(i.per_day) > 0).slice(0, 4).map((i) => ({ item: i.name, item_kn: i.name_kn })),
    expiring_soon: expiring.slice(0, 4).map((e) => ({ item: e.name, item_kn: e.name_kn, qty: n(e.qty), expiry: e.expiry, days_left: e.days_left })),
  };
}

/** One item: how much is on the shelf, its price, and whether people nearby asked for it. */
export async function toolFindItem(shop, q) {
  const [inv, demand] = await Promise.all([
    rpc('ss_inventory', { p_shop: shop.id }),
    rpc('ss_demand', { p_shop: shop.id, p_radius: 5000, p_days: 7 }),
  ]);
  const rows = inv.filter((i) => hit(q, i.name, i.name_kn, i.slug, i.brand)).slice(0, 4);
  if (!rows.length) {
    const asked = demand.find((d) => hit(q, d.name, d.name_kn));
    return { found: false, query: q, note: 'This item is not on the shop shelf list.', ...(asked ? { people_nearby_asked_this_week: n(asked.searches) } : {}) };
  }
  return {
    found: true,
    items: rows.map((i) => {
      const d = demand.find((x) => x.item_id === i.item_id);
      return {
        item: i.name, item_kn: i.name_kn, brand: i.brand || undefined, size: i.size || undefined,
        in_stock: `${n(i.qty)} ${i.unit}`, price_rupees: n(i.price), per_unit: i.unit,
        days_left: n(i.days_left), expiry: i.expiry || undefined,
        stock_may_be_wrong: n(i.confidence) < 0.75 || undefined,
        people_nearby_asked_this_week: d ? n(d.searches) : 0,
      };
    }),
  };
}

/** One customer's khata: how much they owe and since when. */
export async function toolFindCustomer(shop, q) {
  const people = await rpc('ss_khata_people', { p_shop: shop.id });
  const rows = people.filter((p) => hit(q, p.name)).slice(0, 4);
  if (!rows.length) return { found: false, query: q, note: 'No khata with this name.', khata_names: people.slice(0, 8).map((p) => p.name) };
  return {
    found: true,
    customers: rows.map((p) => ({
      name: p.name, owes_rupees: money(p.balance), entries: Number(p.entries || 0),
      since: p.since?.slice(0, 10), last_entry: p.last_entry_at?.slice(0, 10), has_phone: Boolean(p.phone),
    })),
  };
}
