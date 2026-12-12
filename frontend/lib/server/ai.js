// AI action pipeline: chit photo, shop voice, wholesaler bill, customer photo/voice search.
// Every input is matched to the shared catalogue by slug, then priced from the shop's own stock.
import 'server-only';
import { geminiJSON, mediaPart } from './gemini';
import { catalog, catalogPrompt } from './catalog';
import { select } from './db';
import { convert } from '../units';

const LINE = {
  type: 'object',
  properties: {
    text: { type: 'string', description: 'the line exactly as written or spoken' },
    slug: { type: 'string', description: 'matching catalogue slug, or empty string if no item matches' },
    name: { type: 'string', description: 'clean English item name' },
    qty: { type: 'number' },
    unit: { type: 'string' },
    rate: { type: 'number', description: 'price per unit if written/spoken, else 0' },
    amount: { type: 'number', description: 'line total if written/spoken, else 0' },
    confidence: { type: 'number', description: '0 to 1: how sure you are about item and quantity' },
  },
  required: ['text', 'slug', 'name', 'qty', 'unit', 'rate', 'amount', 'confidence'],
};

// photo reads also say where each line is on the paper, so the app can highlight it while the bill builds
const LINE_IMG = {
  ...LINE,
  properties: {
    ...LINE.properties,
    box: { type: 'array', items: { type: 'integer' }, description: 'where this line is written on the image: [ymin, xmin, ymax, xmax], each 0 to 1000' },
  },
};

const RULES = `Rules:
- Match every item to ONE catalogue slug from the list. Shopkeepers write and speak in Kannada, Hindi, English or a mix ("sakkare", "chini", "ಸಕ್ಕರೆ" all mean sugar). Use the aliases.
- If nothing in the catalogue fits, set slug to "" and still give a clean English name.
- qty is a number in the unit written. "1/2 kg" or "ardha kg" = 0.5 kg. "250" next to dal usually means 250 g. "2 dozen" = 24 pc.
- unit must be one of: kg, g, l, ml, pkt, pc, bottle, strip, ft, m, roll, box, bag, inch. Default to the catalogue unit.
- Read prices only if they are written or spoken. Never invent prices; use 0.
- confidence below 0.6 when the handwriting or audio is unclear.`;

async function shopPrices(shopId) {
  if (!shopId) return {};
  const rows = await select(`ss_stock?shop_id=eq.${shopId}&select=item_id,price,qty`);
  return Object.fromEntries(rows.map((r) => [r.item_id, r]));
}

/** Turn AI lines into bill lines with item ids, shop prices, current stock. */
async function enrich(lines, shopId) {
  const items = await catalog();
  const bySlug = Object.fromEntries(items.map((i) => [i.slug, i]));
  const prices = await shopPrices(shopId);
  return (lines || [])
    .filter((l) => l && (l.slug || l.name) && Number(l.qty) > 0)
    .map((l) => {
      const it = bySlug[l.slug] || null;
      const unit = l.unit || it?.unit || 'pc';
      const stock = it ? prices[it.id] : null;
      const perItemUnit = Number(stock?.price ?? it?.mrp ?? 0);
      // shop price is per catalogue unit; express per line unit (250 g of a per-kg item)
      let rate = Number(l.rate) || 0;
      if (!rate && Number(l.amount) && Number(l.qty)) rate = Number(l.amount) / Number(l.qty);
      if (!rate && it) rate = perItemUnit * convert(1, unit, it.unit);
      return {
        text: l.text,
        item_id: it?.id || null,
        slug: it?.slug || null,
        name: it?.name || l.name,
        name_kn: it?.name_kn || null,
        icon: it?.icon || null,
        qty: Number(l.qty),
        unit,
        rate: Math.round(rate * 100) / 100,
        gst_rate: Number(it?.gst_rate || 0),
        hsn: it?.hsn || null,
        box: Array.isArray(l.box) && l.box.length === 4 && l.box.every((n) => Number.isFinite(Number(n))) ? l.box.map((n) => Math.max(0, Math.min(1000, Number(n)))) : null,
        confidence: it ? Math.max(0, Math.min(1, Number(l.confidence) || 0.5)) : Math.min(0.4, Number(l.confidence) || 0.3),
        in_stock: stock ? Number(stock.qty) : null,
        stock_unit: it?.unit || null,
      };
    });
}

export async function readChit({ image, shopId }) {
  const items = await catalog();
  const out = await geminiJSON({
    system: `You read handwritten shopping chits (lists) from Indian village shops and turn them into bill lines.\n${RULES}\n\nCatalogue (slug | English | Kannada | aliases | unit):\n${catalogPrompt(items)}`,
    parts: [mediaPart(image), { text: 'Read this chit. Also return the customer name if written, and payment if written (cash / upi / khata=credit/udhaar/saala).' }],
    schema: {
      type: 'object',
      properties: {
        customer_name: { type: 'string' },
        payment: { type: 'string', enum: ['cash', 'upi', 'khata', 'unknown'] },
        lines: { type: 'array', items: LINE_IMG },
      },
      required: ['customer_name', 'payment', 'lines'],
    },
  });
  return { customer_name: out.customer_name || '', payment: out.payment || 'unknown', lines: await enrich(out.lines, shopId) };
}

export async function readStockIn({ image, shopId }) {
  const items = await catalog();
  const out = await geminiJSON({
    system: `You read wholesaler invoices / purchase bills for Indian village shops. Extract what came INTO the shop.\n${RULES}\nFor stock-in, rate is the purchase rate per unit if printed.\n\nCatalogue (slug | English | Kannada | aliases | unit):\n${catalogPrompt(items)}`,
    parts: [mediaPart(image), { text: 'Read this purchase bill. Return the supplier name and every line.' }],
    schema: {
      type: 'object',
      properties: { supplier: { type: 'string' }, lines: { type: 'array', items: LINE_IMG } },
      required: ['supplier', 'lines'],
    },
  });
  return { supplier: out.supplier || '', lines: await enrich(out.lines, shopId) };
}

export async function shopVoice({ audio, text, shopId }) {
  const items = await catalog();
  const parts = audio ? [mediaPart(audio), { text: 'This is the shopkeeper speaking. Understand what they want done.' }] : [{ text: `Shopkeeper said: "${text}"` }];
  const out = await geminiJSON({
    system: `You are the voice helper of a village shop billing app. The shopkeeper speaks Kannada, Hindi, English or a mix, in short phrases like:
"Ravi ge 2 kg sakkare, 1 Parle-G, saala" -> bill for Ravi on khata (credit)
"ಎರಡು ಕೆಜಿ ಅಕ್ಕಿ ಒಂದು ಲೀಟರ್ ಎಣ್ಣೆ, ಫೋನ್ ಪೇ" -> bill paid by UPI
"Ravi ka 200 udhaar" -> khata_credit 200 for Ravi (no items)
"Manjunath 500 kotta" / "Manjunath paid 500" -> khata_payment 500
"sakkare mugidide" / "sugar khatam" -> stock_update out
"20 kg rice bantu" / "rice 20 kg aaya" -> stock_update add 20 kg
"sugar 40 kg ide" -> stock_update set 40 kg
Pick ONE intent. For bills fill lines. For stock_update fill stock. For khata fill customer_name and amount.
transcript: what was said, in the original script. say: a very short confirmation in simple Kannada (one sentence).
${RULES}

Catalogue (slug | English | Kannada | aliases | unit):
${catalogPrompt(items)}`,
    parts,
    schema: {
      type: 'object',
      properties: {
        transcript: { type: 'string' },
        intent: { type: 'string', enum: ['bill', 'khata_credit', 'khata_payment', 'stock_update', 'unclear'] },
        customer_name: { type: 'string' },
        payment: { type: 'string', enum: ['cash', 'upi', 'khata', 'unknown'] },
        amount: { type: 'number' },
        lines: { type: 'array', items: LINE },
        stock: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              slug: { type: 'string' }, name: { type: 'string' }, qty: { type: 'number' }, unit: { type: 'string' },
              mode: { type: 'string', enum: ['set', 'add', 'out'] },
            },
            required: ['slug', 'name', 'qty', 'unit', 'mode'],
          },
        },
        say: { type: 'string' },
      },
      required: ['transcript', 'intent', 'customer_name', 'payment', 'amount', 'lines', 'stock', 'say'],
    },
  });
  const bySlug = Object.fromEntries(items.map((i) => [i.slug, i]));
  return {
    transcript: out.transcript,
    intent: out.intent,
    customer_name: out.customer_name || '',
    payment: out.payment || 'unknown',
    amount: Number(out.amount) || 0,
    say: out.say || '',
    lines: await enrich(out.lines, shopId),
    stock: (out.stock || []).map((s) => {
      const it = bySlug[s.slug];
      return it ? { item_id: it.id, slug: it.slug, name: it.name, name_kn: it.name_kn, icon: it.icon, unit: it.unit,
        qty: convert(Number(s.qty) || 0, s.unit || it.unit, it.unit), mode: s.mode } : null;
    }).filter(Boolean),
  };
}

/** Customer: "what is this?" from a photo of an empty packet, or a spoken query. */
export async function customerFind({ image, audio, text }) {
  const items = await catalog();
  const media = image || audio;
  const out = await geminiJSON({
    system: `A villager is looking for something to buy in nearby shops. ${image ? 'They photographed the item, its empty packet or a broken part.' : 'They said what they need, in Kannada, Hindi, English or a mix.'}
Find the best catalogue match. If none fits, slug "" and describe the item in 1 to 3 simple English words.
Catalogue (slug | English | Kannada | aliases | unit):\n${catalogPrompt(items)}`,
    parts: media ? [mediaPart(media), { text: 'What do they need?' }] : [{ text: `They said: "${text}". What do they need?` }],
    schema: {
      type: 'object',
      properties: { heard: { type: 'string' }, slug: { type: 'string' }, query: { type: 'string' } },
      required: ['heard', 'slug', 'query'],
    },
  });
  const it = items.find((i) => i.slug === out.slug);
  return { heard: out.heard, query: it?.name || out.query, item: it || null };
}

/**
 * Shop details from a photo instead of a form.
 *   signboard: the painted board over the shop -> shop name (as written, plus the other script) and a phone number if painted
 *   gst:       the GST registration certificate -> GSTIN, names, and whether it is a regular or composition registration
 */
export async function readShopDoc({ image, kind }) {
  if (kind === 'gst') {
    const out = await geminiJSON({
      system: `You read Indian GST registration certificates (Form GST REG-06) from a phone photo. Copy values exactly as printed.
- gstin: the 15-character GSTIN, capital letters and digits only, or empty string if you cannot read every character with certainty.
- legal_name, trade_name: as printed (empty string if missing).
- type: "composition" if the certificate says Composition (or "Composition Taxable Person"), "regular" if it says Regular, else "".`,
      parts: [mediaPart(image), { text: 'Read this GST certificate.' }],
      schema: {
        type: 'object',
        properties: { gstin: { type: 'string' }, legal_name: { type: 'string' }, trade_name: { type: 'string' }, type: { type: 'string', enum: ['regular', 'composition', ''] } },
        required: ['gstin', 'legal_name', 'trade_name', 'type'],
      },
      timeoutMs: 30000,
    });
    const gstin = String(out.gstin || '').toUpperCase().replace(/[^0-9A-Z]/g, '');
    return { gstin: /^[0-9]{2}[A-Z0-9]{13}$/.test(gstin) ? gstin : '', legal_name: out.legal_name || '', trade_name: out.trade_name || '', type: out.type || '' };
  }
  const out = await geminiJSON({
    system: `You read the signboard of a small Indian shop (Karnataka) from a phone photo. Boards are often painted, in Kannada, English or both.
- name_kn: the shop name in Kannada script. If the board has only English, write the same name in Kannada script the way people say it.
- name_en: the shop name in English letters. If the board has only Kannada, transliterate it the way it is said (e.g. "Sri Ramu Kirana Store").
- Keep words like Sri / ಶ್ರೀ, Kirana, Stores, Medicals, Hardware as on the board. Do not add words that are not on the board, apart from the transliteration.
- phone: a 10-digit Indian mobile number if one is painted on the board, digits only, else empty string. Never guess digits.
- owner_name: a person's name if the board shows "Prop." or "Owner", else empty string.`,
    parts: [mediaPart(image), { text: 'Read this shop board.' }],
    schema: {
      type: 'object',
      properties: { name_kn: { type: 'string' }, name_en: { type: 'string' }, phone: { type: 'string' }, owner_name: { type: 'string' } },
      required: ['name_kn', 'name_en', 'phone', 'owner_name'],
    },
    timeoutMs: 30000,
  });
  const phone = String(out.phone || '').replace(/\D/g, '').slice(-10);
  // boards are often painted in capitals; keep the name readable ("SRI LAKSHMI STORES" -> "Sri Lakshmi Stores")
  let en = (out.name_en || '').trim();
  if (/[A-Z]/.test(en) && en === en.toUpperCase()) en = en.toLowerCase().replace(/\b([a-z])/g, (m) => m.toUpperCase());
  return { name_kn: (out.name_kn || '').trim(), name_en: en, phone: /^[6-9]\d{9}$/.test(phone) ? phone : '', owner_name: (out.owner_name || '').trim() };
}
