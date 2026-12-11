-- Server access without the service_role key.
-- The Next.js server sends header  x-ss-key: <secret>  with the anon key.
-- RLS lets a request write (and read private tables) only when that header matches,
-- or when the caller really is service_role. The browser never sees the secret.

create schema if not exists ss_private;
revoke all on schema ss_private from public, anon, authenticated;

create table if not exists ss_private.server_secret (secret text not null);

create or replace function public.ss_is_server() returns boolean
language plpgsql stable security definer set search_path = public, ss_private as $$
declare h text; c text;
begin
  c := coalesce(nullif(current_setting('request.jwt.claims', true), '')::json->>'role', '');
  if c = 'service_role' then return true; end if;
  h := coalesce(nullif(current_setting('request.headers', true), '')::json->>'x-ss-key', '');
  return h <> '' and exists (select 1 from ss_private.server_secret s where s.secret = h);
end $$;
revoke all on function public.ss_is_server() from public;
grant execute on function public.ss_is_server() to anon, authenticated, service_role;

do $$
declare t text;
begin
  foreach t in array array['ss_shops','ss_items','ss_stock','ss_stock_events','ss_customers','ss_sales','ss_sale_lines',
                           'ss_khata_entries','ss_stock_ins','ss_searches','ss_requests','ss_request_members',
                           'ss_reservations','ss_notifications'] loop
    execute format('drop policy if exists ss_server on public.%I', t);
    execute format('create policy ss_server on public.%I for all to anon, authenticated using (public.ss_is_server()) with check (public.ss_is_server())', t);
  end loop;
end $$;

-- Functions are SECURITY INVOKER, so RLS above still guards every write they make.
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'ss\_%' and p.proname <> 'ss_is_server' loop
    execute format('grant execute on function %s to anon, authenticated', f.sig);
  end loop;
end $$;
