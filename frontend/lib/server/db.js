// Server-only data access. Uses PostgREST with the anon key plus the server secret
// header (x-ss-key) that RLS checks (db/003_setu_server_access.sql). Never import in client code.
import 'server-only';

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL?.replace(/\/$/, '') + '/rest/v1';
const ANON = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
const SERVER = process.env.SS_SERVER_KEY;
const SERVICE = process.env.SUPABASE_SERVICE_ROLE_KEY; // optional: used if a real service key is set

function headers(extra = {}) {
  const key = SERVICE || ANON;
  return {
    apikey: key,
    Authorization: `Bearer ${key}`,
    'Content-Type': 'application/json',
    ...(SERVER ? { 'x-ss-key': SERVER } : {}),
    ...extra,
  };
}

export class DbError extends Error {
  constructor(status, body) {
    super(body?.message || `Database error ${status}`);
    this.status = status;
    this.body = body;
  }
}

async function handle(res) {
  const text = await res.text();
  const body = text ? JSON.parse(text) : null;
  if (!res.ok) throw new DbError(res.status, body);
  return body;
}

export async function rpc(fn, args = {}) {
  const res = await fetch(`${URL}/rpc/${fn}`, { method: 'POST', headers: headers(), body: JSON.stringify(args), cache: 'no-store' });
  return handle(res);
}

export async function select(path) {
  const res = await fetch(`${URL}/${path}`, { headers: headers(), cache: 'no-store' });
  return handle(res);
}

export async function insert(table, rows, { returning = true, upsert = false, onConflict } = {}) {
  const prefer = [returning ? 'return=representation' : 'return=minimal'];
  if (upsert) prefer.push('resolution=merge-duplicates');
  const q = onConflict ? `?on_conflict=${onConflict}` : '';
  const res = await fetch(`${URL}/${table}${q}`, { method: 'POST', headers: headers({ Prefer: prefer.join(',') }), body: JSON.stringify(rows), cache: 'no-store' });
  return handle(res);
}

export async function update(path, patch) {
  const res = await fetch(`${URL}/${path}`, { method: 'PATCH', headers: headers({ Prefer: 'return=representation' }), body: JSON.stringify(patch), cache: 'no-store' });
  return handle(res);
}

export async function remove(path) {
  const res = await fetch(`${URL}/${path}`, { method: 'DELETE', headers: headers({ Prefer: 'return=minimal' }), cache: 'no-store' });
  return handle(res);
}

export const uuidRe = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
