import { rpc } from '@/lib/server/db';
import { json, route, need } from '@/lib/server/http';

// GET /api/shops?lat=&lng=&radius= -> all shops around, with how many items each has
export const GET = route(async (req) => {
  const p = req.nextUrl.searchParams;
  const lat = Number(p.get('lat')), lng = Number(p.get('lng'));
  need(isFinite(lat) && isFinite(lng), 'lat and lng needed');
  return json(await rpc('ss_shops_near', { p_lat: lat, p_lng: lng, p_radius: Math.min(Number(p.get('radius')) || 15000, 30000) }));
});
