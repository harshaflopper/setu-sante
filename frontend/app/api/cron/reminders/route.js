import { select } from '@/lib/server/db';
import { getShop } from '@/lib/server/shop';
import { remind, siteUrl } from '@/lib/server/reminders';
import { json, route } from '@/lib/server/http';

// Daily (vercel.json cron): every shop's due udhaar reminders. Vercel sends "Authorization: Bearer $CRON_SECRET".
export const GET = route(async (req) => {
  if (!process.env.CRON_SECRET || req.headers.get('authorization') !== `Bearer ${process.env.CRON_SECRET}`) return json({ error: 'unauthorized' }, 401);
  const shops = await select('ss_customers?balance=gt.0&phone=not.is.null&reminders=is.true&select=shop_id');
  const ids = [...new Set(shops.map((s) => s.shop_id))];
  const out = {};
  for (const id of ids) {
    const shop = await getShop(id);
    const r = await remind({ shop, base: siteUrl(req), kind: 'auto' });
    out[shop.slug] = r.map((x) => x.status);
  }
  return json({ shops: ids.length, out });
});
