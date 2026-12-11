import { select, uuidRe } from '@/lib/server/db';

// GET /api/photo/:shop/:item -> the shopkeeper's own product photo (small JPEG kept server-side)
export async function GET(_req, { params }) {
  if (!uuidRe.test(params.shop) || !uuidRe.test(params.item)) return new Response('bad id', { status: 400 });
  const [pv] = await select(`ss_stock_private?shop_id=eq.${params.shop}&item_id=eq.${params.item}&select=photo_url`);
  let url = pv?.photo_url;
  if (!url) { const [it] = await select(`ss_items?id=eq.${params.item}&select=photo_url`); url = it?.photo_url; }
  const m = /^data:([^;]+);base64,(.*)$/s.exec(url || '');
  if (!m) return new Response('no photo', { status: 404, headers: { 'Cache-Control': 'public, max-age=300' } });
  return new Response(Buffer.from(m[2], 'base64'), {
    headers: { 'Content-Type': m[1], 'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800' },
  });
}
