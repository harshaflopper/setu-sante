import { listRequests, teamOnly } from '@/lib/server/requests';
import { json, route } from '@/lib/server/http';

// GET /api/team/requests?status=waiting|approved|rejected|cancelled  (header x-team-key) -> requests, newest first
export const GET = route(async (req) => {
  teamOnly(req);
  return json(await listRequests({ status: req.nextUrl.searchParams.get('status') || 'waiting' }));
});
