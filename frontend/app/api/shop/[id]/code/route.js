import { owns, rotateCode } from '@/lib/server/owner';
import { json, route } from '@/lib/server/http';

// POST /api/shop/:id/code -> {code}: a new 4-digit code to add another phone (owner only; the old code stops working)
export const POST = route(async (req, { params }) => {
  const id = await owns(req, params.id);
  return json({ code: await rotateCode(id) });
});
