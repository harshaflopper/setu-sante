import { cancelRequest, requestStatus } from '@/lib/server/requests';
import { json, route } from '@/lib/server/http';

// POST /api/join/:id {ticket, cancel?} -> {status, ...}; once approved, the first check also returns {key, shop_id, slug}
export const POST = route(async (req, { params }) => {
  const b = await req.json().catch(() => ({}));
  return json(b.cancel ? await cancelRequest(params.id, b.ticket) : await requestStatus(params.id, b.ticket));
});
