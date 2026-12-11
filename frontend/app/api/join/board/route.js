import { readShopDoc } from '@/lib/server/ai';
import { json, route, need } from '@/lib/server/http';
export const maxDuration = 45;

// POST /api/join/board {image, device} -> {name_kn, name_en, phone, owner_name}: read the signboard while asking to join.
// No shop yet, so no shop key: a small per-device limit stops anyone using this as a free photo reader.
const seen = new Map();
export const POST = route(async (req) => {
  const b = await req.json().catch(() => ({}));
  need(typeof b.image === 'string' && b.image.startsWith('data:image/') && b.image.length < 600_000, 'Photo needed');
  const who = String(b.device || req.headers.get('x-forwarded-for') || 'x').slice(0, 80);
  const now = Date.now(), recent = (seen.get(who) || []).filter((t) => now - t < 3600e3);
  if (recent.length >= 12) { const e = new Error('Too many photos. Try again later.'); e.status = 429; throw e; }
  seen.set(who, [...recent, now]);
  return json(await readShopDoc({ image: b.image, kind: 'signboard' }));
});
