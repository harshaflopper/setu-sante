import { owns } from '@/lib/server/owner';
import { uuidRe } from '@/lib/server/db';
import { getShop } from '@/lib/server/shop';
import { remind, siteUrl } from '@/lib/server/reminders';
import { json, route, need } from '@/lib/server/http';

// POST /api/khata/remind {shop_id, customer_ids?: uuid[], kind?: 'auto'|'manual'}
// auto: everyone due today (or the listed ones among them). manual: the listed people (max once in 20 h each).
export const POST = route(async (req) => {
  const b = await req.json();
  await owns(req, b.shop_id); // only a phone linked to this shop
  need(uuidRe.test(b.shop_id || ''), 'shop_id needed');
  const ids = Array.isArray(b.customer_ids) ? b.customer_ids.filter((x) => uuidRe.test(x)).slice(0, 50) : null;
  const kind = b.kind === 'manual' ? 'manual' : 'auto';
  need(kind === 'auto' || ids?.length, 'Who should get the reminder?');
  const shop = await getShop(b.shop_id);
  return json({ results: await remind({ shop, base: siteUrl(req), customerIds: ids, kind }) });
});
