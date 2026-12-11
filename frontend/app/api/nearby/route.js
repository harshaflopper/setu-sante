import { rpc } from '@/lib/server/db';
import { json, route, need } from '@/lib/server/http';

// GET /api/nearby?lat=&lng=&radius= -> every catalogue item with how many shops around have it and how far the nearest is.
// Counts only: no price, no quantity (stock stays server-side).
export const GET = route(async (req) => {
  const p = req.nextUrl.searchParams;
  const lat = Number(p.get('lat')), lng = Number(p.get('lng'));
  need(isFinite(lat) && isFinite(lng), 'lat and lng needed');
  const rows = await rpc('ss_items_near', { p_lat: lat, p_lng: lng, p_radius: Math.min(Number(p.get('radius')) || 15000, 30000) });
  return json(rows.map((r) => ({ id: r.item_id, slug: r.slug, name: r.name, name_kn: r.name_kn, icon: r.icon, category: r.category, unit: r.unit,
    shops: Number(r.shops) || 0, nearest_m: r.nearest_m == null ? null : Math.round(r.nearest_m) })));
});
