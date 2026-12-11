import { select, uuidRe } from '@/lib/server/db';

// GET /api/itemphoto/:item -> the catalogue photo of an item (any shop's own photo of it, else the catalogue's)
export async function GET(_req, { params }) {
  if (!uuidRe.test(params.item)) return new Response('bad id', { status: 400 });
  const [it] = await select(`ss_items?id=eq.${params.item}&select=photo_url`);
  let url = it?.photo_url;
  if (!url) { const [pv] = await select(`ss_stock_private?item_id=eq.${params.item}&photo_url=not.is.null&select=photo_url&limit=1`); url = pv?.photo_url; }
  const m = /^data:([^;]+);base64,(.*)$/s.exec(url || '');
  if (!m) return new Response('no photo', { status: 404, headers: { 'Cache-Control': 'public, max-age=600' } });
  return new Response(Buffer.from(m[2], 'base64'), {
    headers: { 'Content-Type': m[1], 'Cache-Control': 'public, max-age=86400, stale-while-revalidate=604800' },
  });
}
