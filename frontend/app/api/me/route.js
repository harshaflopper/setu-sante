import { rpc, select, update } from '@/lib/server/db';
import { json, route, need } from '@/lib/server/http';

// GET /api/me?device=.. -> this phone's notifications, asks, reservations, and what it could not find (with who has it now)
export const GET = route(async (req) => {
  const d = req.nextUrl.searchParams.get('device');
  need(d && d.length < 80, 'device needed');
  const dev = encodeURIComponent(d);
  const [notes, members, resv, misses] = await Promise.all([
    select(`ss_notifications?device_id=eq.${dev}&order=created_at.desc&limit=30&select=id,kind,title,body,read,created_at,shop:ss_shops(id,name,name_kn,landmark,landmark_kn,lat,lng,phone),item:ss_items(id,name,name_kn,icon,unit)`),
    select(`ss_request_members?device_id=eq.${dev}&select=created_at,request:ss_requests(id,status,asks,created_at,fulfilled_at,item:ss_items(id,name,name_kn,icon),shop:ss_shops(id,name,name_kn,landmark,lat,lng))&order=created_at.desc&limit=20`),
    select(`ss_reservations?device_id=eq.${dev}&order=created_at.desc&limit=20&select=id,qty,status,expires_at,created_at,shop:ss_shops(id,name,name_kn,landmark,landmark_kn,lat,lng,phone),item:ss_items(id,name,name_kn,icon,unit)`),
    // what this phone looked for and did not find, and which shop has it now (if any)
    rpc('ss_device_misses', { p_device: d, p_days: 14 }).catch(() => []),
  ]);
  return json({
    notifications: notes, requests: members.map((m) => m.request).filter(Boolean), reservations: resv,
    misses: misses.map((m) => ({
      item: { id: m.item_id, name: m.name, name_kn: m.name_kn, icon: m.icon, unit: m.unit, category: m.category }, at: m.searched_at, times: m.times,
      shop: m.shop_id ? { id: m.shop_id, shop_id: m.shop_id, name: m.shop_name, name_kn: m.shop_name_kn, landmark: m.landmark, landmark_kn: m.landmark_kn, phone: m.phone, lat: m.lat, lng: m.lng } : null,
      dist: m.dist == null ? null : Math.round(m.dist),
    })),
  });
});

// POST /api/me {device} -> mark notifications read
export const POST = route(async (req) => {
  const b = await req.json();
  need(b.device, 'device needed');
  await update(`ss_notifications?device_id=eq.${encodeURIComponent(b.device)}&read=eq.false`, { read: true });
  return json({ ok: true });
});
