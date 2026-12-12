// Inventory AI: (1) look at a photo and say what products are in it, where, and what the pack
// itself tells us (MRP, expiry, size); (2) one voice note fills in what the photo cannot show.
import 'server-only';
import { geminiJSON, mediaPart } from './gemini';
import { catalog, catalogPrompt } from './catalog';
import { select } from './db';
import { convert } from '../units';

const UNITS = ['kg', 'g', 'l', 'ml', 'pkt', 'pc', 'bottle', 'strip', 'ft', 'm', 'roll', 'box', 'bag', 'inch'];
const CATS = ['kirana', 'medical', 'hardware', 'electrical', 'agri', 'utensils', 'bakery', 'stationery', 'general'];

const DETECTED = {
  type: 'object',
  properties: {
    box_2d: { type: 'array', items: { type: 'integer' }, description: '[ymin, xmin, ymax, xmax] normalised 0-1000 around this product' },
    slug: { type: 'string', description: 'catalogue slug if this is the same product (same kind and size), else ""' },
    name: { type: 'string', description: 'clear English shop name with size, e.g. "Steel Kadai 2 L", "Parle-G Biscuit 100 g", "PVC Pipe 1/2 inch"' },
    name_kn: { type: 'string', description: 'the Kannada name a village shopkeeper would say, in Kannada script' },
    brand: { type: 'string' },
    size: { type: 'string', description: 'pack size or dimension if visible or obvious, e.g. "100 g", "2 L", "1/2 inch"' },
    category: { type: 'string', enum: CATS },
    unit: { type: 'string', enum: UNITS, description: 'how it is counted when sold: pc for utensils and packets sold whole, kg for loose grain, m for wire, etc.' },
    count_visible: { type: 'integer', description: 'how many separate physical packs/pieces of this product you can SEE in the photo (1 if one pack). Never use a number printed on the pack ("Total 10", "10 pcs" are product names, not counts). 0 if unsure' },
    mrp: { type: 'number', description: 'MRP printed on the pack, 0 if not readable. Never guess.' },
    expiry: { type: 'string', description: 'expiry / best-before as YYYY-MM-DD if printed and readable (convert "best before 6 months from mfg" using the mfg date), else ""' },
    aliases: { type: 'array', items: { type: 'string' }, description: 'other names villagers use: Kannada words in Latin letters, Hindi, brand-as-name. 2 to 5 short words.' },
    confidence: { type: 'number', description: '0 to 1 how sure you are what this product is' },
  },
  required: ['box_2d', 'slug', 'name', 'name_kn', 'brand', 'size', 'category', 'unit', 'count_visible', 'mrp', 'expiry', 'aliases', 'confidence'],
};

async function shopStock(shopId) {
  if (!shopId) return {};
  const [rows, priv] = await Promise.all([
    select(`ss_stock?shop_id=eq.${shopId}&select=item_id,qty,price,mrp`),
    select(`ss_stock_private?shop_id=eq.${shopId}&select=item_id,cost_price`),
  ]);
  const cost = Object.fromEntries(priv.map((r) => [r.item_id, r.cost_price]));
  return Object.fromEntries(rows.map((r) => [r.item_id, { ...r, cost_price: cost[r.item_id] ?? null }]));
}

/** mode: 'item' (one product, maybe several pieces) | 'shelf' (a row of different products) */
export async function identify({ image, shopId, mode = 'item', models }) {
  const items = await catalog();
  const today = new Date().toISOString().slice(0, 10);
  const out = await geminiJSON({
    timeoutMs: 30000,
    ...(models ? { models } : {}),
    system: `You help a village shopkeeper in Karnataka record their stock by photographing it. Today is ${today}.
${mode === 'shelf'
  ? 'The photo shows a shelf or a row with DIFFERENT products. Return every distinct product you can identify (up to 15). Group identical units of the same product into ONE entry and count them.'
  : 'The photo shows ONE product (maybe several identical pieces). Return exactly one entry for the main product.'}
Read everything printed on the pack: brand, size, MRP ("MRP Rs."), expiry / use-by / best-before. Only report MRP and expiry when you can actually read them.
Match to the shop's catalogue below only when it is the same product and size; otherwise slug "".
Utensils, hardware, electrical parts are fine: name them the way a shop would (material, type, size).
Catalogue (slug | English | Kannada | aliases | unit):
${catalogPrompt(items)}`,
    parts: [mediaPart(image), { text: 'What products are in this photo?' }],
    schema: { type: 'object', properties: { items: { type: 'array', items: DETECTED } }, required: ['items'] },
  });
  const bySlug = Object.fromEntries(items.map((i) => [i.slug, i]));
  const stock = await shopStock(shopId);
  return (out.items || []).filter((d) => d.name).slice(0, mode === 'shelf' ? 15 : 1).map((d, k) => {
    const it = bySlug[d.slug] || null;
    const st = it ? stock[it.id] : null;
    const box = Array.isArray(d.box_2d) && d.box_2d.length === 4 ? d.box_2d.map((v) => Math.max(0, Math.min(1000, Number(v) || 0))) : null;
    return {
      key: `d${Date.now().toString(36)}${k}`,
      box,
      item_id: it?.id || null,
      is_new: !it,
      name: it?.name || d.name,
      name_kn: it?.name_kn || d.name_kn || '',
      brand: d.brand || it?.brand || '',
      size: d.size || it?.size || '',
      category: it?.category || d.category || 'general',
      unit: it?.unit || d.unit || 'pc',
      aliases: d.aliases || [],
      confidence: Math.max(0, Math.min(1, Number(d.confidence) || 0.5)),
      in_stock: st ? Number(st.qty) : null,
      qty: Number(d.count_visible) > 0 ? Number(d.count_visible) : null,
      price: st?.price != null ? Number(st.price) : null,
      cost_price: st?.cost_price != null ? Number(st.cost_price) : null,
      mrp: Number(d.mrp) > 0 ? Number(d.mrp) : (st?.mrp != null ? Number(st.mrp) : (it?.mrp != null ? Number(it.mrp) : null)),
      mrp_from_pack: Number(d.mrp) > 0,
      expiry: /^\d{4}-\d{2}-\d{2}$/.test(d.expiry || '') ? d.expiry : null,
      expiry_from_pack: /^\d{4}-\d{2}-\d{2}$/.test(d.expiry || ''),
    };
  });
}

/** One voice note (or text) fills qty / prices / expiry for the items on screen. */
export async function fillByVoice({ audio, text, items }) {
  const t0 = Date.now();
  const today = new Date().toISOString().slice(0, 10);
  const list = items.map((i, n) => `${n + 1}. key=${i.key} | ${i.name}${i.name_kn ? ' / ' + i.name_kn : ''} | unit ${i.unit}` +
    ` | now: qty ${i.qty ?? '?'}, selling ${i.price ?? '?'}, cost ${i.cost_price ?? '?'}, MRP ${i.mrp ?? '?'}, expiry ${i.expiry ?? '?'}`).join('\n');
  const parts = audio ? [mediaPart(audio), { text: 'The shopkeeper is describing the items on screen.' }] : [{ text: `Shopkeeper said: "${text}"` }];
  const out = await geminiJSON({
    system: `A village shopkeeper is adding stock. Items on screen, in order:
${list}
They speak Kannada, Hindi, English or a mix, casually. Understand numbers said as words ("aaru" = 6, "ಮುನ್ನೂರ ಐವತ್ತು" = 350, "dhai sau" = 250, "ardha" = 0.5, "dozen" = 12).
Map what they say to the items by their number n (1, 2, 3 ...) and copy that item's key. If there is only one item, everything is about it. "first one / modalaneyadu" = item 1, and so on.
Kannada numbers to listen for carefully: ಒಂದು 1, ಎರಡು 2, ಮೂರು 3, ನಾಲ್ಕು 4, ಐದು 5, ಆರು 6, ಏಳು 7, ಎಂಟು 8, ಒಂಬತ್ತು 9, ಹತ್ತು 10, ಹನ್ನೆರಡು 12, ಇಪ್ಪತ್ತು 20, ಇಪ್ಪತ್ತೈದು 25, ಮೂವತ್ತು 30, ನಲವತ್ತು 40, ಐವತ್ತು 50, ಅರವತ್ತು 60, ಎಪ್ಪತ್ತು 70, ಎಂಬತ್ತು 80, ತೊಂಬತ್ತು 90, ನೂರು 100, ನೂರ ಇಪ್ಪತ್ತು 120, ಇನ್ನೂರು 200, ಐನೂರು 500, ಸಾವಿರ 1000, "ಐದೈದು" = 5 each.
An item name followed by a number is usually its count ("ಪೆನ್ ಇಪ್ಪತ್ತು" = 20 pens; a word heard as "ಇವತ್ತು" right after an item name is almost always "ಇಪ್ಪತ್ತು" = 20). A number with ರೂಪಾಯಿ / rupees / "ಗೆ ಮಾರ್ತೀನಿ" is a price.
"each / ellaa / sab" applies to all items. "MRP ge / MRP pe" means selling price = MRP.
selling price = price they sell at ("ಮಾರ್ತೀನಿ", "bechta", "sell"). cost_price = what they paid ("ತಂದಿದ್ದು", "kharida", "bought at", "wholesale").
low_level = "alert me when below N" / "N ಕ್ಕಿಂತ ಕಡಿಮೆ ಆದ್ರೆ ಹೇಳು".
expiry: convert to YYYY-MM-DD; today is ${today}. "next March" = last day of next March.
Return only fields they actually said; use -1 for numbers not said and "" for expiry not said.
qty is in the item's unit (convert "5 kg" to the item unit if different; 2 dozen pieces = 24).
transcript: exactly what was said, in the original script. say: a one-line confirmation in simple Kannada.`,
    parts,
    schema: {
      type: 'object',
      properties: {
        transcript: { type: 'string' },
        say: { type: 'string' },
        updates: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              n: { type: 'integer' }, key: { type: 'string' }, qty: { type: 'number' }, price: { type: 'number' }, cost_price: { type: 'number' },
              mrp: { type: 'number' }, low_level: { type: 'number' }, expiry: { type: 'string' },
            },
            required: ['n', 'key', 'qty', 'price', 'cost_price', 'mrp', 'low_level', 'expiry'],
          },
        },
      },
      required: ['transcript', 'say', 'updates'],
    },
  });
  // match by the copied key, else by the item number, else (one item on screen) to that item
  const keys = new Set(items.map((i) => i.key));
  const keyOf = (u) => (keys.has(u.key) ? u.key : items[Number(u.n) - 1]?.key || (items.length === 1 ? items[0].key : null));
  const updates = (out.updates || []).map((u) => ({ ...u, key: keyOf(u) })).filter((u) => u.key).map((u) => {
    const v = { key: u.key };
    for (const f of ['qty', 'price', 'cost_price', 'mrp', 'low_level']) if (Number(u[f]) >= 0 && u[f] !== null) v[f] = Number(u[f]);
    if (/^\d{4}-\d{2}-\d{2}$/.test(u.expiry || '')) v.expiry = u.expiry;
    return v;
  });
  console.log('[fill]', audio ? 'audio' : 'text', `${Date.now() - t0}ms`, `items=${items.length}`, `updates=${updates.length}`, JSON.stringify(updates).slice(0, 160), (text || out.transcript || '').slice(0, 80));
  return { transcript: out.transcript || '', say: out.say || '', updates };
}

export { convert };
