import { ownShop } from '@/lib/server/owner';
import { getPaper } from '@/lib/server/paper';
import { json, route } from '@/lib/server/http';
import { AGENTS, shopToken } from '@/lib/server/voice';
export const maxDuration = 60;

// GET /api/shop/:id/voice[?mode=news] -> what the phone needs to start a voice call with the shop's agent:
// the agent id, a 45-minute token that lets the agent read this shop only, and (news) today's bulletin to read out.
export const GET = route(async (req, { params }) => {
  const shop = await ownShop(req, params.id);
  const news = req.nextUrl.searchParams.get('mode') === 'news';
  let bulletin = '';
  if (news) {
    const paper = await getPaper(shop).catch(() => null);
    bulletin = paper?.words?.bulletin_kn || '';
  }
  return json({
    agent_id: news ? AGENTS.news : AGENTS.helper,
    vars: {
      shop_token: shopToken(shop.id),
      shop_name: shop.name_kn || shop.name,
      owner_name: shop.owner_name || '',
      ...(news ? { bulletin: bulletin || `ನಮಸ್ಕಾರ, ${shop.name_kn || shop.name}. ಇಂದಿನ ಸುದ್ದಿ ಇನ್ನೂ ಸಿದ್ಧವಾಗಿಲ್ಲ.` } : {}),
    },
  });
});
