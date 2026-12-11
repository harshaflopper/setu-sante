import { owns } from '@/lib/server/owner';
import { uuidRe } from '@/lib/server/db';
import { khataVoice } from '@/lib/server/khata-ai';
import { json, route, need } from '@/lib/server/http';
export const maxDuration = 60;

// POST /api/ai/khata {shop_id, audio?: dataURL, text?: string} -> {transcript, say, actions:[{kind,name,amount,phone,customer,options}]}
// Only understands; nothing is written until the shopkeeper taps Save.
export const POST = route(async (req) => {
  const b = await req.json();
  await owns(req, b.shop_id); // only a phone linked to this shop
  need(uuidRe.test(b.shop_id || ''), 'shop_id needed');
  need(b.audio || (b.text && String(b.text).trim()), 'Say something');
  return json(await khataVoice({ audio: b.audio, text: b.text ? String(b.text).slice(0, 500) : null, shopId: b.shop_id }));
});
