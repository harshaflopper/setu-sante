import { rpc, select, uuidRe } from '@/lib/server/db';
import { owns } from '@/lib/server/owner';
import { json, route, need } from '@/lib/server/http';

// PATCH /api/reservations/:id {status}
export const PATCH = route(async (req, { params }) => {
  const b = await req.json();
  need(uuidRe.test(params.id), 'bad id');
  need(['accepted', 'declined', 'collected', 'expired'].includes(b.status), 'bad status');
  const [r] = await select(`ss_reservations?id=eq.${params.id}&select=shop_id`);
  need(r, 'Not found');
  await owns(req, r.shop_id); // only the shop the reservation is for
  return json(await rpc('ss_update_reservation', { p_id: params.id, p_status: b.status }));
});
