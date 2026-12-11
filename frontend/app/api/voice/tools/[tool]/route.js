import { json, route, BadRequest } from '@/lib/server/http';
import { voiceShop, toolShopToday, toolFindItem, toolFindCustomer } from '@/lib/server/voice';
export const dynamic = 'force-dynamic';

// POST /api/voice/tools/:tool  (called by the ElevenLabs agents, never by the app)
// body: { shop_token, item?, name? }. Read-only: the agent can look things up, not change them.
export const POST = route(async (req, { params }) => {
  const body = await req.json().catch(() => ({}));
  const shop = await voiceShop(req, body);
  switch (params.tool) {
    case 'shop_today': return json(await toolShopToday(shop));
    case 'find_item': return json(await toolFindItem(shop, String(body.item || '').slice(0, 60)));
    case 'find_customer': return json(await toolFindCustomer(shop, String(body.name || '').slice(0, 60)));
    default: throw new BadRequest('Unknown tool');
  }
});
