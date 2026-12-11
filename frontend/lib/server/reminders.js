// Udhaar reminders: write the SMS, keep a row in ss_reminders (with a short pay-link code), send it through Vendel.
import { insert, rpc, select, update } from '@/lib/server/db';
import { sendSms } from '@/lib/server/sms';

const rs = (n) => `₹${Math.round(Number(n)).toLocaleString('en-IN')}`;

/** The SMS, in Kannada, short enough for two SMS parts. */
export function reminderText({ shop, name, amount, link }) {
  const first = String(name || '').trim().split(/\s+/)[0];
  const sname = shop.name_kn || shop.name;
  return `${sname}: ನಮಸ್ಕಾರ ${first}, ನಿಮ್ಮ ಬಾಕಿ ${rs(amount)}. UPI ಮೂಲಕ ಕಟ್ಟಲು: ${link}`;
}

export function siteUrl(req) {
  if (process.env.NEXT_PUBLIC_SITE_URL) return process.env.NEXT_PUBLIC_SITE_URL.replace(/\/$/, '');
  const h = req?.headers;
  const host = h?.get('x-forwarded-host') || h?.get('host') || 'localhost:3000';
  const proto = h?.get('x-forwarded-proto') || (host.startsWith('localhost') ? 'http' : 'https');
  return `${proto}://${host}`;
}

/**
 * Send reminders to people of one shop.
 * kind 'auto': only people who are due (ss_reminders_due: balance > 0, phone, reminders on, reminder_days passed).
 * kind 'manual': the listed people, but never the same person twice within 20 hours.
 */
export async function remind({ shop, base, customerIds, kind = 'auto' }) {
  let people;
  if (kind === 'auto') {
    people = await rpc('ss_reminders_due', { p_shop: shop.id });
    if (customerIds?.length) people = people.filter((p) => customerIds.includes(p.customer_id));
  } else {
    const rows = await select(`ss_customers?shop_id=eq.${shop.id}&id=in.(${customerIds.join(',')})&select=id,name,phone,balance,last_reminded_at`);
    people = rows.map((r) => ({ customer_id: r.id, ...r }));
  }
  const out = [];
  for (const p of people) {
    if (!p.phone) { out.push({ customer_id: p.customer_id, name: p.name, status: 'no_phone' }); continue; }
    if (!(Number(p.balance) > 0)) { out.push({ customer_id: p.customer_id, name: p.name, status: 'nothing_due' }); continue; }
    if (p.last_reminded_at && Date.now() - new Date(p.last_reminded_at) < 20 * 3600e3) { out.push({ customer_id: p.customer_id, name: p.name, status: 'too_soon' }); continue; }
    const [row] = await insert('ss_reminders', [{ shop_id: shop.id, customer_id: p.customer_id, amount: p.balance, channel: 'sms', status: 'queued', kind, body: '' }]);
    const body = reminderText({ shop, name: p.name, amount: p.balance, link: `${base}/p/${row.code}` });
    const r = await sendSms({ to: p.phone, body });
    const now = new Date().toISOString();
    await update(`ss_reminders?id=eq.${row.id}`, { body, status: r.status, provider_ref: r.ref || null, error: r.error || null, sent_at: r.status === 'failed' ? null : now });
    // only a real send counts: a dry run (no SMS key yet) must not hold back the real reminder later
    if (r.status === 'sent') await update(`ss_customers?id=eq.${p.customer_id}`, { last_reminded_at: now });
    out.push({ customer_id: p.customer_id, name: p.name, amount: Number(p.balance), status: r.status, error: r.error, body, code: row.code });
  }
  return out;
}
