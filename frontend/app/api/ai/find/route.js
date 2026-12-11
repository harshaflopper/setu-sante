import { customerFind } from '@/lib/server/ai';
import { json, route, need } from '@/lib/server/http';
export const maxDuration = 60;
// POST /api/ai/find {image?: dataURL, audio?: dataURL}
export const POST = route(async (req) => {
  const b = await req.json();
  need(b.image || b.audio, 'Photo or voice needed');
  return json(await customerFind({ image: b.image, audio: b.audio }));
});
