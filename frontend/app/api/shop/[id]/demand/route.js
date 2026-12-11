import { ownShop } from '@/lib/server/owner';
import { rpc } from '@/lib/server/db';
import { getShop } from '@/lib/server/shop';
import { json, route } from '@/lib/server/http';
import { catalog } from '@/lib/server/catalog';
import { sellsCategory } from '@/lib/places';

// GET /api/shop/:id/demand?radius=5000&days=7 -> demand list + points for the 3D demand radar
export const GET = route(async (req, { params }) => {
  const shop = await ownShop(req, params.id);
  const p = req.nextUrl.searchParams;
  const radius = Math.min(Number(p.get('radius')) || 5000, 15000), days = Math.min(Number(p.get('days')) || 7, 30);
  const [list, points] = await Promise.all([
    rpc('ss_demand', { p_shop: shop.id, p_radius: radius, p_days: days }),
    rpc('ss_demand_points', { p_shop: shop.id, p_radius: radius, p_days: days }),
  ]);
  const cat = Object.fromEntries((await catalog()).map((i) => [i.id, i.category]));
  const mine = list.filter((d) => Number(d.have_qty) > 0 || sellsCategory(shop.category, cat[d.item_id]));
  return json({ shop: { id: shop.id, lat: shop.lat, lng: shop.lng, name: shop.name }, list: mine, points });
});
