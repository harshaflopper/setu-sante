// Daily Shop Paper. Facts come only from the shop's own data and the searches around it; the AI only writes
// the words (headlines in simple Kannada + a one-minute bulletin script). One edition per shop per day, cached.
import 'server-only';
import { insert, rpc, select } from './db';
import { geminiJSON } from './gemini';
import { catalog } from './catalog';
import { sellsCategory } from '@/lib/places';

const n = (v) => Number(v || 0);
const OWN_LINE = {
  utensils: ['utensils'], kirana: ['grocery', 'dairy', 'snacks', 'household', 'personal'], general: ['grocery', 'dairy', 'snacks', 'household', 'personal'],
  medical: ['medical', 'personal'], hardware: ['hardware', 'electrical'], electrical: ['electrical', 'hardware'],
  stationery: ['stationery'], bakery: ['snacks', 'dairy'], agri: ['agri'],
};
const ownLine = (shopCat, itemCat) => (OWN_LINE[shopCat] || [itemCat]).includes(itemCat);
export const istDay = (d = new Date()) => new Date(d.getTime() + 5.5 * 3600e3).toISOString().slice(0, 10);

export async function paperFacts(shop) {
  const [demand, points, inv, sales, expiring, khata, people, cats] = await Promise.all([
    rpc('ss_demand', { p_shop: shop.id, p_radius: 5000, p_days: 7 }),
    rpc('ss_demand_points', { p_shop: shop.id, p_radius: 5000, p_days: 7 }),
    rpc('ss_inventory', { p_shop: shop.id }),
    rpc('ss_paper_sales', { p_shop: shop.id, p_days: 7 }),
    rpc('ss_expiring', { p_shop: shop.id, p_days: 20 }),
    rpc('ss_khata_summary', { p_shop: shop.id }),
    rpc('ss_khata_people', { p_shop: shop.id }),
    catalog(),
  ]);
  const cat = Object.fromEntries(cats.map((i) => [i.id, i.category]));
  const byId = Object.fromEntries(cats.map((i) => [i.id, i]));
  const since = new Date(Date.now() - 7 * 86400e3).toISOString();
  const [lines, bills7] = await Promise.all([
    select(`ss_sale_lines?select=item_id,name,qty,unit,amount,ss_sales!inner(shop_id,created_at)&ss_sales.shop_id=eq.${shop.id}&ss_sales.created_at=gte.${since}`).catch(() => []),
    select(`ss_sales?select=total,payment_mode,created_at&shop_id=eq.${shop.id}&created_at=gte.${since}`).catch(() => []),
  ]);
  const today = istDay();
  const yday = istDay(new Date(Date.now() - 86400e3));

  // searches near the shop, per day, last 7 days
  const perDay = {};
  for (let i = 6; i >= 0; i--) perDay[istDay(new Date(Date.now() - i * 86400e3))] = { all: 0, missed: 0 };
  for (const p of points) { const d = istDay(new Date(p.created_at)); if (perDay[d]) { perDay[d].all++; if (!p.found) perDay[d].missed++; } }

  const searched = demand.map((d) => ({
    item_id: d.item_id, name: d.name, name_kn: d.name_kn, unit: d.unit,
    searches: n(d.searches), not_found: n(d.not_found), asks: n(d.asks), have: n(d.have_qty),
    sells: sellsCategory(shop.category, cat[d.item_id]),
  })).sort((a, b) => b.searches - a.searches);
  // ---- predictive: searched near you this week, not kept in your shop (whether or not another shop had it)
  const notHere = searched.filter((s) => s.have <= 0 && ownLine(shop.category, cat[s.item_id]) && s.searches + s.asks > 0)
    .sort((a, b) => (b.searches + b.asks) - (a.searches + a.asks))
    .map((s) => ({ ...s, people: s.searches + s.asks, nowhere: s.not_found + s.asks > 0 && s.not_found >= s.searches / 2 }));
  const missed = searched.filter((s) => s.have <= 0 && ownLine(shop.category, cat[s.item_id]) && s.not_found + s.asks > 0)
    .sort((a, b) => (b.not_found + b.asks) - (a.not_found + a.asks));

  const days = (sales.days || []).map((d) => ({ day: d.day, total: n(d.total), bills: n(d.bills) }));
  const ydayRow = days.find((d) => d.day === yday) || { total: 0, bills: 0 };
  ydayRow.total = Math.round(ydayRow.total);
  const past = days.filter((d) => d.day !== today);
  const avg = past.length ? past.reduce((s, d) => s + d.total, 0) / 7 : 0;

  // ---- descriptive: what this shop sold this week
  const soldMap = {};
  for (const l of lines) {
    const k = l.item_id || l.name;
    const it = byId[l.item_id] || {};
    const m = soldMap[k] || (soldMap[k] = { item_id: l.item_id, name: it.name || l.name, name_kn: it.name_kn || l.name, unit: l.unit, qty: 0, amount: 0, bills: 0 });
    m.qty += n(l.qty); m.amount += n(l.amount); m.bills += 1;
  }
  const sold = Object.values(soldMap).sort((x, y) => y.amount - x.amount).map((x) => ({ ...x, amount: Math.round(x.amount) }));
  const modes = { cash: 0, upi: 0, khata: 0 };
  const dayTotals = {};
  for (const b of bills7) { modes[b.payment_mode] = (modes[b.payment_mode] || 0) + n(b.total); const d = istDay(new Date(b.created_at)); dayTotals[d] = (dayTotals[d] || 0) + n(b.total); }
  const bestDay = Object.entries(dayTotals).sort((x, y) => y[1] - x[1])[0];
  const week = {
    total: Math.round(bills7.reduce((t, b) => t + n(b.total), 0)), bills: bills7.length,
    best_day: bestDay ? { day: bestDay[0], total: Math.round(bestDay[1]) } : null,
    modes: Object.fromEntries(Object.entries(modes).map(([k, v]) => [k, Math.round(v)])),
    top: sold.slice(0, 6),
    // in stock but hardly sold this week: money sitting on the shelf
    slow: inv.filter((i) => n(i.qty) > 0).map((i) => ({ item_id: i.item_id, name: i.name, name_kn: i.name_kn, unit: i.unit, qty: n(i.qty),
      sold: soldMap[i.item_id]?.qty || 0, value: Math.round(n(i.qty) * n(i.cost_price ?? i.price)) }))
      .sort((x, y) => x.sold - y.sold || y.value - x.value)
      .filter((x) => x.sold <= 3).slice(0, 3),
  };

  const slow = inv.filter((i) => n(i.qty) > 0 && !n(i.per_day) && new Date(i.updated_at) < new Date(Date.now() - 10 * 86400e3))
    .map((i) => ({ item_id: i.item_id, name: i.name, name_kn: i.name_kn, unit: i.unit, qty: n(i.qty), value: Math.round(n(i.qty) * n(i.cost_price ?? i.price)) }))
    .sort((a, b) => b.value - a.value).slice(0, 4);
  const runningOut = inv.filter((i) => n(i.qty) > 0 && i.days_left != null && n(i.days_left) <= 3)
    .map((i) => ({ item_id: i.item_id, name: i.name, name_kn: i.name_kn, unit: i.unit, qty: n(i.qty), days_left: n(i.days_left),
      per_day: n(i.per_day), bring: Math.max(1, Math.ceil(n(i.per_day) * 7 - n(i.qty))) }))
    .sort((a, b) => a.days_left - b.days_left).slice(0, 4);

  return {
    day: today,
    edition: Math.max(1, Math.round((Date.now() - new Date(shop.created_at || Date.now())) / 86400e3) + 1),
    shop: { name: shop.name, name_kn: shop.name_kn, village: shop.village, village_kn: shop.village_kn, landmark_kn: shop.landmark_kn },
    area: {
      searches_7d: points.filter((p) => ownLine(shop.category, cat[p.item_id])).length,
      missed_7d: points.filter((p) => !p.found && ownLine(shop.category, cat[p.item_id])).length,
      per_day: Object.entries(perDay).map(([day, v]) => ({ day, ...v })),
      // only what this kind of shop sells (or already has): a kirana paper should not tell the owner to stock pipes
      searched: searched.filter((x) => ownLine(shop.category, cat[x.item_id]) || x.have > 0).slice(0, 8),
      missed: missed.slice(0, 4).map((m) => ({ ...m, people: m.not_found + m.asks })),
      not_here: notHere.slice(0, 8),
      // where the people who searched for the lead item were, in metres from the shop (east = +x, north = +y)
      dots: (() => {
        const id = (missed[0] || notHere[0])?.item_id;
        if (!id || shop.lat == null) return [];
        return points.filter((p) => p.item_id === id && p.lat != null)
          .map((p) => ({ x: Math.round((p.lng - shop.lng) * 108000), y: Math.round((p.lat - shop.lat) * 111000) })).slice(0, 60);
      })(),
    },
    week,
    sales: { yesterday: ydayRow, avg_per_day: Math.round(avg), days, top: (sales.top || []).map((t) => ({ ...t, qty: n(t.qty) })) },
    slow, running_out: runningOut,
    expiring: expiring.slice(0, 5).map((e) => ({ item_id: e.item_id, name: e.name, name_kn: e.name_kn, expiry: e.expiry, days_left: n(e.days_left), qty: n(e.qty) })),
    // always-true news, so a new shop's paper is never empty: its own shelf, the shops around it, the season ahead
    shelf: {
      items: inv.filter((i) => n(i.qty) > 0).length,
      added_7d: inv.filter((i) => new Date(i.updated_at) > new Date(Date.now() - 7 * 86400e3) && i.is_new)
        .slice(0, 4).map((i) => ({ item_id: i.item_id, name: i.name, name_kn: i.name_kn })),
      photo: inv.find((i) => i.has_photo)?.item_id || null,
    },
    neighbours: await neighbours(shop),
    season: season(shop.category, today),
    udhaar: {
      outstanding: n(khata.outstanding), people: n(khata.people), collected_7d: n(khata.collected_7d), given_7d: n(khata.given_7d),
      top: (await select(`ss_customers?select=name,note,balance,promise_on&shop_id=eq.${shop.id}&balance=gt.0&order=balance.desc&limit=4`).catch(() => []))
        .map((p) => ({ name: p.note ? `${p.name} (${p.note})` : p.name, balance: n(p.balance), promise_on: p.promise_on })),
    },
  };
}

/** Other shops on Setu Sante within 3 km, nearest first: who is around, what kind, how many things they keep. */
async function neighbours(shop) {
  if (shop.lat == null) return [];
  const [shops, stock] = await Promise.all([
    select('ss_shops?select=id,name,name_kn,category,lat,lng'),
    select('ss_stock?select=shop_id&qty=gt.0'),
  ]);
  const count = {};
  for (const r of stock) count[r.shop_id] = (count[r.shop_id] || 0) + 1;
  return shops.filter((x) => x.id !== shop.id && x.lat != null)
    .map((x) => ({ id: x.id, name: x.name, name_kn: x.name_kn, category: x.category, items: count[x.id] || 0,
      m: Math.round(Math.hypot((x.lat - shop.lat) * 111000, (x.lng - shop.lng) * 108000)) }))
    .filter((x) => x.m < 3000).sort((a, b) => a.m - b.m).slice(0, 5);
}

// What the coming weeks usually bring, by kind of shop. General knowledge a shopkeeper carries in his head, written down
// for him; month windows only (no made-up exact dates for lunar festivals).
const SEASONS = [
  { from: '12-01', to: '12-31', kn: 'ಕ್ರಿಸ್‌ಮಸ್, ಹೊಸ ವರ್ಷ', en: 'Christmas and New Year', tips: {
    bakery: ['ಕೇಕ್, ಪ್ಲಮ್ ಕೇಕ್‌ಗೆ ಬೇಡಿಕೆ ಹೆಚ್ಚು. ಮುಂಚಿತವಾಗಿ ಆರ್ಡರ್ ತೆಗೆದುಕೊಳ್ಳಿ.', 'Cakes and plum cakes sell more. Take orders early.'],
    medical: ['ಚಳಿಗಾಲ: ಕೆಮ್ಮು, ಶೀತ. ಥರ್ಮಾಮೀಟರ್, ಬಿಸಿ ನೀರಿನ ಚೀಲ, ಮಾಸ್ಕ್ ಇಟ್ಟುಕೊಳ್ಳಿ.', 'Winter colds: keep thermometers, hot water bags and masks.'],
    stationery: ['ಹೊಸ ವರ್ಷದ ಡೈರಿ, ಕ್ಯಾಲೆಂಡರ್, ಗ್ರೀಟಿಂಗ್ ಕಾರ್ಡ್ ಕೇಳುತ್ತಾರೆ.', 'People ask for new-year diaries, calendars and cards.'],
    utensils: ['ಸಂಕ್ರಾಂತಿ ಮತ್ತು ಮದುವೆ ಸೀಸನ್ ಬರುತ್ತಿದೆ: ಹೊಸ ಪಾತ್ರೆ, ಉಡುಗೊರೆ ಸೆಟ್ ತಯಾರಿಸಿ.', 'Sankranti and the wedding season are coming: get gift sets and new vessels ready.'],
    hardware: ['ಹೊಸ ವರ್ಷಕ್ಕೆ ಮನೆ ದೀಪಾಲಂಕಾರ: LED ಸರ, ಬಲ್ಬ್, ಎಕ್ಸ್‌ಟೆನ್ಶನ್ ಬೋರ್ಡ್.', 'New-year lights: LED strings, bulbs, extension boards.'],
    general: ['ಚಳಿಗಾಲ: ಬಿಸಿ ಪಾನೀಯ, ಬಿಸ್ಕತ್, ಕ್ರೀಮ್ ಹೆಚ್ಚು ಮಾರುತ್ತದೆ.', 'Winter: hot drinks, biscuits and creams sell more.'] } },
  { from: '01-01', to: '01-20', kn: 'ಮಕರ ಸಂಕ್ರಾಂತಿ', en: 'Makara Sankranti', tips: {
    general: ['ಎಳ್ಳು, ಬೆಲ್ಲ, ಕಡಲೆಕಾಯಿ, ಕೊಬ್ಬರಿ ಮುಂಚೆಯೇ ತರಿಸಿ.', 'Bring sesame, jaggery, groundnut and copra early.'],
    utensils: ['ಎಳ್ಳು-ಬೆಲ್ಲ ಹಂಚಲು ತಟ್ಟೆ, ಡಬ್ಬಿ, ಹೊಸ ಪಾತ್ರೆಗೆ ಬೇಡಿಕೆ.', 'Plates and boxes for ellu-bella, and new vessels, sell more.'],
    bakery: ['ಹಬ್ಬದ ಸಿಹಿ ಮತ್ತು ಬಿಸ್ಕತ್ ಪ್ಯಾಕ್ ಇಡಿ.', 'Keep festive sweets and biscuit packs.'],
    stationery: ['ರಂಗೋಲಿ ಬಣ್ಣ, ಗಾಳಿಪಟ ಕೇಳುತ್ತಾರೆ.', 'People ask for rangoli colours and kites.'],
    medical: ['ಚಳಿ ಇನ್ನೂ ಇದೆ: ಶೀತದ ಮಾತ್ರೆ, ವೇಪರ್ ರಬ್.', 'Still cold: cold tablets and vapour rubs.'],
    hardware: ['ಹಬ್ಬಕ್ಕೆ ಮನೆ ರಿಪೇರಿ: ಸ್ವಿಚ್, ಬಲ್ಬ್, ಪೈಪ್ ಫಿಟ್ಟಿಂಗ್.', 'Festival home repairs: switches, bulbs, pipe fittings.'] } },
  { from: '01-21', to: '03-31', kn: 'ಪರೀಕ್ಷೆ ಸೀಸನ್', en: 'Exam season', tips: {
    stationery: ['ಪೆನ್, ಜಾಮಿಟ್ರಿ ಬಾಕ್ಸ್, ಎಕ್ಸಾಂ ಪ್ಯಾಡ್ ಹೆಚ್ಚು ತರಿಸಿ.', 'Stock more pens, geometry boxes and exam pads.'],
    general: ['ಬೇಸಿಗೆ ಬರುತ್ತಿದೆ: ತಂಪು ಪಾನೀಯ, ORS.', 'Summer is coming: cold drinks and ORS.'],
    medical: ['ಬಿಸಿಲು ಶುರು: ORS, ಸನ್‌ಸ್ಕ್ರೀನ್.', 'Heat starts: ORS and sunscreen.'],
    utensils: ['ಮದುವೆ ಸೀಸನ್: ಉಡುಗೊರೆ ಸೆಟ್, ದೊಡ್ಡ ಪಾತ್ರೆ.', 'Wedding season: gift sets, big vessels.'],
    bakery: ['ಮಕ್ಕಳ ಪರೀಕ್ಷೆ: ಸಂಜೆ ತಿಂಡಿ ಹೆಚ್ಚು ಮಾರುತ್ತದೆ.', 'Exam evenings: snacks sell more.'],
    hardware: ['ಬೇಸಿಗೆ: ಫ್ಯಾನ್ ರಿಪೇರಿ, ನೀರಿನ ಪೈಪ್.', 'Summer: fan repairs, water pipes.'] } },
];
function season(category, day) {
  const md = day.slice(5);
  const s = SEASONS.find((x) => md >= x.from && md <= x.to);
  if (!s) return null;
  const key = s.tips[category] ? category : ['kirana', 'general'].includes(category) ? 'general' : category === 'electrical' ? 'hardware' : 'general';
  const tip = s.tips[key];
  return { kn: s.kn, en: s.en, tip_kn: tip[0], tip_en: tip[1] };
}

/** Headlines + one-minute bulletin, written only from the facts. */
async function writeWords(f) {
  const out = await geminiJSON({
    system: `You are the editor of a tiny daily newspaper made for ONE village shopkeeper in Karnataka.
Write ONLY from the facts given (JSON). Never invent numbers, items, people or events. If a section has no facts, return an empty string for it.
Language: simple spoken Kannada a village shopkeeper reads easily (Kannada script), short sentences, no English words unless they are product names people say that way.
Also give English versions of the headlines (plain, short).
- lead: the single most useful news for the shop today. Prefer missed customer demand nearby (people searched and no shop had it). Headline max 9 words; standfirst one sentence saying what to do.
- demand / sales / slow / udhaar: one short headline each (max 8 words).
What the facts mean:
- area.searches_7d: searches made in the Setu Sante app by people within 5 km in the last 7 days. area.missed: items people searched for where NO shop nearby had stock (people = not_found + asks; asks = people who pressed "tell me when it comes"). These people did not come to this shop; they found nothing anywhere nearby. If this shop stocks it, the app sends them here.
- sales.yesterday: this shop's bills yesterday. sales.top: most sold items this week (qty in the item's unit). running_out: items that will finish in days_left days at the current selling speed.
- shelf: how many items this shop has in stock and what was newly added. neighbours: other shops on Setu Sante within 3 km (m = metres). season: what the coming weeks usually bring for this kind of shop, with a tip. If there is no missed demand, make the lead about the season tip.
- area.not_here: items people within 5 km searched for this week that THIS shop does not keep (people = searches; nowhere = no shop nearby had it). This is the predictive part: what to start keeping.
- week: this shop's own week (total rupees, bills, best_day, modes = cash / upi / khata rupees, top = best sellers by rupees, slow = in stock but sold 0 to 3 this week). This is the descriptive part.
- running_out[].bring: how many to bring for one more week at the current speed.
- Headlines are statements, never questions. Never use the question mark character.
- slow: items with stock but no sale for over 10 days (value = money stuck). expiring: batches expiring in days_left days. udhaar: credit customers owe this shop.
- bulletin_kn: a news bulletin script to be read aloud in about 60 seconds (110 to 140 words), warm radio-news tone, starting with "ನಮಸ್ಕಾರ" and the shop name. First the predictive news (what people nearby searched for that this shop does not keep, and what will run out soon), then the descriptive news (this week's sales, best sellers, slow items, udhaar), ending with a one-line suggestion for today. Numbers as digits.`,
    parts: [{ text: JSON.stringify(f) }],
    schema: {
      type: 'object',
      properties: {
        lead_kn: { type: 'string' }, lead_en: { type: 'string' }, standfirst_kn: { type: 'string' }, standfirst_en: { type: 'string' },
        demand_kn: { type: 'string' }, demand_en: { type: 'string' },
        sales_kn: { type: 'string' }, sales_en: { type: 'string' },
        slow_kn: { type: 'string' }, slow_en: { type: 'string' },
        udhaar_kn: { type: 'string' }, udhaar_en: { type: 'string' },
        bulletin_kn: { type: 'string' },
      },
      required: ['lead_kn', 'lead_en', 'standfirst_kn', 'standfirst_en', 'demand_kn', 'demand_en', 'sales_kn', 'sales_en', 'slow_kn', 'slow_en', 'udhaar_kn', 'udhaar_en', 'bulletin_kn'],
    },
    timeoutMs: 40000,
  });
  return cleanWords(out);
}

// The model sometimes slips a word in another Indian script (seen: a Malayalam "ഇന്ന" inside Kannada). The voice
// agent would read it wrong, so any word carrying Devanagari..Malayalam letters other than Kannada is dropped.
const OTHER_SCRIPT = /[\u0900-\u0C7F\u0D00-\u0D7F]/;
const cleanText = (v) => (typeof v === 'string' ? v.split(/(\s+)/).filter((w) => !OTHER_SCRIPT.test(w)).join('').replace(/[?\uFFFD]/g, '').replace(/\s{2,}/g, ' ').trim() : v);
export const cleanWords = (w) => (w ? Object.fromEntries(Object.entries(w).map(([k, v]) => [k, cleanText(v)])) : w);

/** Plain headlines if the AI is slow or down, so the paper always comes out. */
function fallbackWords(f) {
  const m = f.area.missed[0];
  const rs = (v) => `₹${Math.round(v).toLocaleString('en-IN')}`;
  return {
    lead_kn: m ? `${m.not_found + m.asks} ಜನ ${m.name_kn || m.name} ಹುಡುಕಿದರು, ಸಿಗಲಿಲ್ಲ` : `ಈ ವಾರ ಸುತ್ತಮುತ್ತ ${f.area.searches_7d} ಹುಡುಕಾಟ`,
    lead_en: m ? `${m.not_found + m.asks} people looked for ${m.name} and found none` : `${f.area.searches_7d} searches near you this week`,
    standfirst_kn: m ? 'ಇದನ್ನು ತರಿಸಿದರೆ ಆ ಗ್ರಾಹಕರು ನಿಮ್ಮ ಅಂಗಡಿಗೆ ಬರುತ್ತಾರೆ.' : '', standfirst_en: m ? 'Stock it and those customers come to you.' : '',
    demand_kn: 'ಸುತ್ತಮುತ್ತ ಜನ ಹುಡುಕಿದ್ದು', demand_en: 'What people nearby looked for',
    sales_kn: `ನಿನ್ನೆ ಮಾರಾಟ ${rs(f.sales.yesterday.total)}`, sales_en: `Yesterday's sales ${rs(f.sales.yesterday.total)}`,
    slow_kn: f.slow.length ? 'ಮಾರಾಟವಾಗದೆ ಕುಳಿತಿರುವುದು' : '', slow_en: f.slow.length ? 'Sitting unsold' : '',
    udhaar_kn: `ಬಾಕಿ ಸಾಲ ${rs(f.udhaar.outstanding)}`, udhaar_en: `Udhaar due ${rs(f.udhaar.outstanding)}`,
    bulletin_kn: '',
    fallback: true,
  };
}

export async function getPaper(shop, { fresh = false } = {}) {
  const day = istDay();
  if (!fresh) {
    const [row] = await select(`ss_papers?shop_id=eq.${shop.id}&day=eq.${day}&select=facts,words,audio_url,created_at`);
    if (row && row.words && !row.words.fallback) return { ...row, words: cleanWords(row.words) };
  }
  const facts = await paperFacts(shop);
  let words;
  try { words = await writeWords(facts); } catch { words = fallbackWords(facts); }
  const row = { shop_id: shop.id, day, facts, words, audio_url: null, created_at: new Date().toISOString() };
  await insert('ss_papers', [row], { upsert: true, onConflict: 'shop_id,day', returning: false });
  return row;
}
