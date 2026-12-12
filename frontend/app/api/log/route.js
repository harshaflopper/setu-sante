import { json, route } from '@/lib/server/http';

// POST /api/log {ev, data} -> one line in the server log, so voice problems on real phones can be seen
// (which step failed, the speech error code, timings). Small and capped; nothing is stored.
export const POST = route(async (req) => {
  const b = await req.json().catch(() => ({}));
  const ev = String(b.ev || '').slice(0, 40);
  const data = JSON.stringify(b.data || {}).slice(0, 300);
  console.log('[client]', ev, data, (req.headers.get('user-agent') || '').slice(0, 90));
  return json({ ok: true });
});
