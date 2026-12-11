import { owns } from '@/lib/server/owner';
import { readStockIn } from '@/lib/server/ai';
import { json, route, need } from '@/lib/server/http';
export const maxDuration = 60;
// POST /api/ai/stockin {shop_id, image: dataURL}
export const POST = route(async (req) => {
  const b = await req.json();
  await owns(req, b.shop_id); // only a phone linked to this shop
  need(b.image, 'Photo needed');
  return json(await readStockIn({ image: b.image, shopId: b.shop_id }));
});
