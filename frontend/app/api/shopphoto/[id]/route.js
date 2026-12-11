import { select, uuidRe } from '@/lib/server/db';

// GET /api/shopphoto/:shopId -> the shop's front photo (its signboard), for customers
export async function GET(_req, { params }) {
  if (!uuidRe.test(params.id)) return new Response('bad id', { status: 400 });
  const [s] = await select(`ss_shops?id=eq.${params.id}&select=photo_url`);
  const m = /^data:([^;]+);base64,(.*)$/s.exec(s?.photo_url || '');
  if (!m) return new Response('no photo', { status: 404, headers: { 'Cache-Control': 'public, max-age=300' } });
  return new Response(Buffer.from(m[2], 'base64'), { headers: { 'Content-Type': m[1], 'Cache-Control': 'public, max-age=3600' } });
}
