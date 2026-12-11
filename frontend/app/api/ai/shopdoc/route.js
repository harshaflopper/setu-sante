import { owns } from '@/lib/server/owner';
import { readShopDoc } from '@/lib/server/ai';
import { json, route, need } from '@/lib/server/http';
export const maxDuration = 45;
// POST /api/ai/shopdoc {kind: 'signboard'|'gst', image: dataURL} -> what the photo says, for Shop details
export const POST = route(async (req) => {
  const b = await req.json();
  await owns(req, b.shop_id); // only a phone linked to this shop
  need(b.image, 'Photo needed');
  need(['signboard', 'gst'].includes(b.kind), 'kind must be signboard or gst');
  return json(await readShopDoc({ image: b.image, kind: b.kind }));
});
