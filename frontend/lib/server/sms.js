// SMS through Vendel (https://vendel.cc): the shop's own Android phone sends the SMS, so it comes from a number
// the customer already knows. POST https://app.vendel.cc/api/sms/send  X-API-Key: vk_...  {recipients, body}
// Without VENDEL_API_KEY nothing is sent: the message is written and kept as a 'dry_run' so the flow can be shown.
const URL_SEND = 'https://app.vendel.cc/api/sms/send';

export const smsLive = () => Boolean(process.env.VENDEL_API_KEY);

export async function sendSms({ to, body }) {
  const digits = String(to || '').replace(/\D/g, '').slice(-10);
  if (digits.length !== 10) return { status: 'failed', error: 'bad phone number' };
  if (!smsLive()) return { status: 'dry_run' };
  try {
    const res = await fetch(URL_SEND, {
      method: 'POST',
      headers: { 'X-API-Key': process.env.VENDEL_API_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({ recipients: [`+91${digits}`], body: body.slice(0, 1600), ...(process.env.VENDEL_DEVICE_ID ? { device_id: process.env.VENDEL_DEVICE_ID } : {}) }),
      signal: AbortSignal.timeout(15000),
    });
    const out = await res.json().catch(() => ({}));
    if (!res.ok) return { status: 'failed', error: out.message || out.error || `HTTP ${res.status}` };
    return { status: 'sent', ref: out.message_ids?.[0] || out.batch_id || null };
  } catch (e) {
    return { status: 'failed', error: e.name === 'TimeoutError' ? 'SMS gateway did not answer' : e.message };
  }
}
