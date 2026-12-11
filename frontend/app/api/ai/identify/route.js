import { owns } from '@/lib/server/owner';
import { identify } from '@/lib/server/inventory-ai';
import { json, route, need } from '@/lib/server/http';
export const maxDuration = 60;

// POST /api/ai/identify {shop_id, image: dataURL, mode: 'item'|'shelf'} -> {items:[...detected]}
export const POST = route(async (req) => {
  const b = await req.json();
  await owns(req, b.shop_id); // only a phone linked to this shop
  need(typeof b.image === 'string' && b.image.startsWith('data:image/'), 'Photo needed');
  const t0 = Date.now();
  const items = await identify({ image: b.image, shopId: b.shop_id, mode: b.mode === 'shelf' ? 'shelf' : 'item',
    // dev only: compare models on the same photo
    models: process.env.NODE_ENV !== 'production' && typeof b.model === 'string' ? [b.model] : undefined });
  return json({ items, ms: Date.now() - t0 });
});
