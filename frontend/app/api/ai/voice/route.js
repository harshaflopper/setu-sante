import { owns } from '@/lib/server/owner';
import { shopVoice } from '@/lib/server/ai';
import { json, route, need } from '@/lib/server/http';
export const maxDuration = 60;
// POST /api/ai/voice {shop_id, audio?: dataURL, text?: string}
export const POST = route(async (req) => {
  const b = await req.json();
  await owns(req, b.shop_id); // only a phone linked to this shop
  need(b.audio || b.text, 'Say something');
  return json(await shopVoice({ audio: b.audio, text: b.text, shopId: b.shop_id }));
});
