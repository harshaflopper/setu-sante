import { ownShop } from '@/lib/server/owner';
import { getShop } from '@/lib/server/shop';
import { getPaper } from '@/lib/server/paper';
import { json, route } from '@/lib/server/http';
import { catalog } from '@/lib/server/catalog';
import { rpc } from '@/lib/server/db';
export const maxDuration = 60;

// GET /api/shop/:id/paper[?fresh=1] -> today's edition {facts, words, audio_url, created_at}
export const GET = route(async (req, { params }) => {
  const shop = await ownShop(req, params.id);
  const out = await getPaper(shop, { fresh: req.nextUrl.searchParams.get('fresh') === '1' });
  // item pictures for the lists (not stored in the cached edition, so old editions get them too)
  const icons = Object.fromEntries((await catalog()).map((i) => [i.id, i.icon]));
  // today's rates box is live (prices change during the day), so it is not part of the cached edition
  const rates = await rpc('ss_paper_rates', { p_shop: shop.id, p_radius: 5000, p_limit: 7 }).catch(() => []);
  return json({ ...out, icons, rates, audio_url: out.audio_url ? true : null });
});
