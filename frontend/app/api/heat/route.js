import { select } from '@/lib/server/db';
import { json, route } from '@/lib/server/http';

// GET /api/heat?days=7 -> recent searches (no device ids) for the live demand layer
export const GET = route(async (req) => {
  const days = Math.min(Number(req.nextUrl.searchParams.get('days')) || 7, 30);
  const since = new Date(Date.now() - days * 864e5).toISOString();
  const rows = await select(`ss_searches?created_at=gte.${since}&select=lat,lng,found,created_at,item:ss_items(name,name_kn,icon)&order=created_at.desc&limit=600`);
  // rounded to about 500 m, the same as the public live feed, so no search can be traced to a house
  return json(rows.map((r) => ({ lat: Math.round(r.lat * 200) / 200, lng: Math.round(r.lng * 200) / 200, found: r.found, at: r.created_at, item: r.item })));
});
