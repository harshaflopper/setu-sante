import { claim } from '@/lib/server/owner';
import { json, route } from '@/lib/server/http';

// POST /api/shop/:id/claim {code?, device?} -> {shop_id, slug, key, code?}
// Link this phone to the shop: free the first time, then with the 4-digit shop code.
export const POST = route(async (req, { params }) => {
  const b = await req.json().catch(() => ({}));
  return json(await claim(params.id, { code: b.code, device: b.device }));
});
