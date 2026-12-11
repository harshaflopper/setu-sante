import { rpc } from '@/lib/server/db';
import { getShop } from '@/lib/server/shop';
import { json, route } from '@/lib/server/http';
// GET /api/shop/:id/landmarks -> named places closest to the shop (temple, school, bus stop...), for "next to ___"
export const GET = route(async (_req, { params }) => {
  const shop = await getShop(params.id);
  const rows = await rpc('ss_near_landmarks', { p_lat: shop.lat, p_lng: shop.lng, p_radius: 400 });
  return json(rows.map((r) => ({ kind: r.kind, name: r.name, name_kn: r.name_kn, m: Math.round(r.dist) })));
});
