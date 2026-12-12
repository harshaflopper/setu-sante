import { createRequest } from '@/lib/server/requests';
import { json, route } from '@/lib/server/http';

// POST /api/join {name, name_kn?, category, phone, lat, lng, accuracy?, photo?, device} -> {id, ticket}
// A shopkeeper asks to add their shop. Nothing is public until the Setu Santhe team approves it.
export const POST = route(async (req) => json(await createRequest(await req.json().catch(() => ({})))));
