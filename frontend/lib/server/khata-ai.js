// Khata voice: "Ravi 200 udhaar", "Ravi Friday kodtini", "bus stand Guru 300", "Manjunath 500 kotta", "Ravi number 98450 12345", several in one go.
// The person is matched against the shop's own customer list; two people with the same name -> ask which one.
import 'server-only';
import { geminiJSON, mediaPart } from './gemini';
import { rpc, select } from './db';

export async function khataVoice({ audio, text, shopId }) {
  const [people, extra] = await Promise.all([rpc('ss_khata_people', { p_shop: shopId }), select(`ss_customers?shop_id=eq.${shopId}&select=id,note`)]);
  const notes = new Map(extra.map((x) => [x.id, x.note]));
  const list = people.slice(0, 300).map((p, i) => `${i + 1} | ${p.name} | ${notes.get(p.id) || '-'} | ${p.phone ? `…${p.phone.slice(-4)}` : 'no phone'} | owes ${Number(p.balance)}`).join('\n');
  const today = new Date(Date.now() + 5.5 * 3600e3).toISOString().slice(0, 10);
  const parts = audio ? [mediaPart(audio), { text: 'The shopkeeper is speaking about their udhaar (credit) book.' }] : [{ text: `Shopkeeper said: "${text}"` }];
  const out = await geminiJSON({
    system: `You keep the udhaar (credit) book of a village shop. The shopkeeper speaks Kannada, Hindi, English or a mix:
"Ravi 200 udhaar" / "Ravi ge 200 saala" / "ರವಿ ಇನ್ನೂರು ಸಾಲ" -> credit 200 to Ravi
"Manjunath 500 kotta" / "Manjunath paid 500" / "ಮಂಜುನಾಥ ಐನೂರು ಕೊಟ್ಟ" -> payment 500 from Manjunath
"Ravi number 9845012345" -> phone for Ravi (amount 0)
"Lakshmi 150 saala, number 9900112233" -> credit 150 and phone
"Bus stand Guru 300 saala" / "teacher Guru" -> name Guru, note "bus stand" / "teacher" (who this Guru is: a place, job or nickname)
"Ravi Friday kodtini antha" / "ರವಿ ಶುಕ್ರವಾರ ಕೊಡ್ತೀನಿ ಅಂದ" -> promise: the date Ravi said he will pay (YYYY-MM-DD), may come with no amount
Today is ${today}. "naale" = tomorrow, "Friday" = the coming Friday, "15th" = the 15th of this or next month.
One sentence can have several people; return one action per person.
Match each person to the customer list by number (the "#" column). Spoken names can be partial, nicknames or in Kannada script.
- If exactly one customer matches, set match to that number.
- If two or more customers could be this person, set match to 0 and list all their numbers in options.
- If nobody matches, match 0, options empty: it is a new customer.
Amounts are rupees; Kannada/Hindi number words must become digits (ಇನ್ನೂರು = 200, paanch sau = 500). Phone numbers: 10 digits, else empty.
name: the person's name in English letters, as said. transcript: what was said, in the original script.
say: one short confirmation in simple Kannada, written in Kannada script (ಕನ್ನಡ ಲಿಪಿ), e.g. "ರವಿಗೆ ₹200 ಸಾಲ ಬರೆದೆ".

Customer list (# | name | note | phone | owes ₹). Use the note to tell two people with the same name apart:
${list || '(no customers yet)'}`,
    parts,
    schema: {
      type: 'object',
      properties: {
        transcript: { type: 'string' },
        actions: {
          type: 'array',
          items: {
            type: 'object',
            properties: {
              kind: { type: 'string', enum: ['credit', 'payment', 'phone', 'promise'] },
              name: { type: 'string' },
              amount: { type: 'number' },
              phone: { type: 'string' },
              note: { type: 'string' },
              promise: { type: 'string' },
              match: { type: 'integer' },
              options: { type: 'array', items: { type: 'integer' } },
            },
            required: ['kind', 'name', 'amount', 'phone', 'note', 'promise', 'match', 'options'],
          },
        },
        say: { type: 'string' },
      },
      required: ['transcript', 'actions', 'say'],
    },
    timeoutMs: 30000,
  });
  const pick = (n) => { const p = people[n - 1]; return p ? { id: p.id, name: p.name, phone: p.phone, note: notes.get(p.id) || null, balance: Number(p.balance) } : null; };
  return {
    transcript: out.transcript || '',
    say: out.say || '',
    actions: (out.actions || []).map((a) => {
      const phone = String(a.phone || '').replace(/\D/g, '').slice(-10);
      const options = (a.options || []).map(pick).filter(Boolean);
      return {
        kind: a.kind, name: a.name, amount: Math.abs(Math.round(Number(a.amount) || 0)),
        note: String(a.note || '').trim().slice(0, 40), promise: /^\d{4}-\d{2}-\d{2}$/.test(a.promise || '') ? a.promise : '',
        phone: phone.length === 10 ? phone : '',
        customer: a.match > 0 ? pick(a.match) : null,
        options: a.match > 0 ? [] : options.length > 1 ? options : [],
      };
    }).filter((a) => a.name || a.customer),
  };
}
