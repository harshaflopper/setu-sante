import { approveRequest, rejectRequest, teamOnly } from '@/lib/server/requests';
import { json, route, need } from '@/lib/server/http';

// POST /api/team/requests/:id {action: 'approve', edits?} -> {shop, code}  |  {action: 'reject', note?} -> {ok}
export const POST = route(async (req, { params }) => {
  teamOnly(req);
  const b = await req.json().catch(() => ({}));
  need(['approve', 'reject'].includes(b.action), 'action must be approve or reject');
  return json(b.action === 'approve' ? await approveRequest(params.id, b.edits || {}) : await rejectRequest(params.id, b.note));
});
