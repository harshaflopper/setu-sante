import 'server-only';
import { NextResponse } from 'next/server';

export const json = (data, status = 200) => NextResponse.json(data, { status, headers: { 'Cache-Control': 'no-store' } });

export function route(handler) {
  return async (req, ctx) => {
    try {
      return await handler(req, ctx);
    } catch (e) {
      const status = e.status === 401 || e.status === 403 || e.status === 429 ? e.status : e.status && e.status < 500 ? 400 : 500;
      if (status !== 401) console.error('[api]', req.method, req.nextUrl?.pathname, e.message, e.body || '');
      return json({ error: e.body?.message || e.message || 'Something went wrong', ...(e.code ? { code: e.code } : {}) }, status);
    }
  };
}

export class BadRequest extends Error {
  constructor(msg) { super(msg); this.status = 400; }
}

export const need = (cond, msg) => { if (!cond) throw new BadRequest(msg); };
