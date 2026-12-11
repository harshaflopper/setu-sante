// Daily Shop Paper. Facts come only from the shop's own data and the searches around it; the AI only writes
// the words (headlines in simple Kannada + a one-minute bulletin script). One edition per shop per day, cached.
import 'server-only';
import { insert, rpc, select } from './db';
import { geminiJSON } from './gemini';
import { catalog } from './catalog';
import { sellsCategory } from '@/lib/places';

const n = (v) => Number(v || 0);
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
  const missed = searched.filter((s) => s.have <= 0 && s.sells && s.not_found + s.asks > 0)
    .sort((a, b) => (b.not_found + b.asks) - (a.not_found + a.asks));

  const days = (sales.days || []).map((d) => ({ day: d.day, total: n(d.total), bills: n(d.bills) }));
  const ydayRow = days.find((d) => d.day === yday) || { total: 0, bills: 0 };
  ydayRow.total = Math.round(ydayRow.total);
  const past = days.filter((d) => d.day !== today);
  const avg = past.length ? past.reduce((s, d) => s + d.total, 0) / 7 : 0;

  const slow = inv.filter((i) => n(i.qty) > 0 && !n(i.per_day) && new Date(i.updated_at) < new Date(Date.now() - 10 * 86400e3))
    .map((i) => ({ item_id: i.item_id, name: i.name, name_kn: i.name_kn, unit: i.unit, qty: n(i.qty), value: Math.round(n(i.qty) * n(i.cost_price ?? i.price)) }))
    .sort((a, b) => b.value - a.value).slice(0, 4);
  const runningOut = inv.filter((i) => n(i.qty) > 0 && i.days_left != null && n(i.days_left) <= 3)
    .map((i) => ({ item_id: i.item_id, name: i.name, name_kn: i.name_kn, unit: i.unit, qty: n(i.qty), days_left: n(i.days_left) }))
    .sort((a, b) => a.days_left - b.days_left).slice(0, 4);

  return {
    day: today,
    edition: Math.max(1, Math.round((Date.now() - new Date(shop.created_at || Date.now())) / 86400e3) + 1),
    shop: { name: shop.name, name_kn: shop.name_kn, village: shop.village, village_kn: shop.village_kn, landmark_kn: shop.landmark_kn },
    area: {
      searches_7d: points.length,
      missed_7d: points.filter((p) => !p.found).length,
      per_day: Object.entries(perDay).map(([day, v]) => ({ day, ...v })),
      // only what this kind of shop sells (or already has): a kirana paper should not tell the owner to stock pipes
      searched: searched.filter((x) => x.sells || x.have > 0).slice(0, 8),
      missed: missed.slice(0, 4).map((m) => ({ ...m, people: m.not_found + m.asks })),
    },
    sales: { yesterday: ydayRow, avg_per_day: Math.round(avg), days, top: (sales.top || []).map((t) => ({ ...t, qty: n(t.qty) })) },
    slow, running_out: runningOut,
    expiring: expiring.slice(0, 5).map((e) => ({ item_id: e.item_id, name: e.name, name_kn: e.name_kn, expiry: e.expiry, days_left: n(e.days_left), qty: n(e.qty) })),
    udhaar: {
      outstanding: n(khata.outstanding), people: n(khata.people), collected_7d: n(khata.collected_7d), given_7d: n(khata.given_7d),
      top: people.filter((p) => n(p.balance) > 0).slice(0, 3).map((p) => ({ name: p.name, balance: n(p.balance), since: p.last_entry_at })),
    },
  };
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
- slow: items with stock but no sale for over 10 days (value = money stuck). expiring: batches expiring in days_left days. udhaar: credit customers owe this shop.
- bulletin_kn: a news bulletin script to be read aloud in about 60 seconds (110 to 140 words), warm radio-news tone, starting with "ನಮಸ್ಕಾರ" and the shop name, ending with a one-line suggestion for today. Numbers as digits.`,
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
const cleanText = (v) => (typeof v === 'string' ? v.split(/(\s+)/).filter((w) => !OTHER_SCRIPT.test(w)).join('').replace(/\s{2,}/g, ' ').trim() : v);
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
