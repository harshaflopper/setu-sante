'use client';
import { createClient } from '@supabase/supabase-js';

let client;
export function supa() {
  if (!client) {
    client = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY, {
      auth: { persistSession: false },
      realtime: { params: { eventsPerSecond: 20 } },
    });
  }
  return client;
}

/** Subscribe to inserts/updates on ss_ tables. specs: [{table, event, filter}], returns unsubscribe. */
export function listen(name, specs, onEvent) {
  let ch = supa().channel(`${name}-${Math.random().toString(36).slice(2, 8)}`);
  for (const s of specs) {
    ch = ch.on('postgres_changes', { event: s.event || '*', schema: 'public', table: s.table, ...(s.filter ? { filter: s.filter } : {}) },
      (payload) => onEvent({ table: s.table, type: payload.eventType, row: payload.new, old: payload.old }));
  }
  ch.subscribe();
  return () => { supa().removeChannel(ch); };
}
