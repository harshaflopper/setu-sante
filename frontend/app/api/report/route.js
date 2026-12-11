import { insert, select, uuidRe } from '@/lib/server/db';
import { json, route, need } from '@/lib/server/http';

// POST /api/report {shop_id, item_id, kind: 'not_there' | 'was_there', device}
// A customer who went to the shop says whether the item was really there. 'not_there' lowers the
// stock confidence, so the shopkeeper's Today screen asks "still have it?".
export const POST = route(async (req) => {
  const b = await req.json();
  need(uuidRe.test(b.shop_id || '') && uuidRe.test(b.item_id || ''), 'shop and item needed');
  need(['not_there', 'was_there'].includes(b.kind), 'bad report');
  need(typeof b.device === 'string' && b.device.length > 4 && b.device.length < 80, 'device needed');
  const since = new Date(Date.now() - 12 * 36e5).toISOString();
  const dup = await select(`ss_stock_reports?shop_id=eq.${b.shop_id}&item_id=eq.${b.item_id}&device_id=eq.${encodeURIComponent(b.device)}&created_at=gte.${since}&select=id&limit=1`);
  if (!dup.length) await insert('ss_stock_reports', [{ shop_id: b.shop_id, item_id: b.item_id, device_id: b.device, kind: b.kind }], { returning: false });
  return json({ ok: true, repeat: dup.length > 0 });
});
