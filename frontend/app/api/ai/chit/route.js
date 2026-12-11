import { owns } from '@/lib/server/owner';
import { readChit } from '@/lib/server/ai';
import { json, route, need } from '@/lib/server/http';
export const maxDuration = 60;
// POST /api/ai/chit {shop_id, image: dataURL}
export const POST = route(async (req) => {
  const b = await req.json();
  await owns(req, b.shop_id); // only a phone linked to this shop
  need(b.image, 'Photo needed');
  return json(await readChit({ image: b.image, shopId: b.shop_id }));
});
