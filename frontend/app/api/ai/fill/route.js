import { fillByVoice } from '@/lib/server/inventory-ai';
import { json, route, need } from '@/lib/server/http';
export const maxDuration = 60;

// POST /api/ai/fill {items:[{key,name,name_kn,unit,qty,price,cost_price,mrp,expiry}], audio?: dataURL, text?: string}
export const POST = route(async (req) => {
  const b = await req.json();
  need(Array.isArray(b.items) && b.items.length, 'No items to fill');
  need(b.audio || (b.text && String(b.text).trim()), 'Say something');
  return json(await fillByVoice({ audio: b.audio, text: b.text, items: b.items.slice(0, 20) }));
});
