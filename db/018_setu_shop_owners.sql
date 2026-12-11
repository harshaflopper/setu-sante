-- 018 (applied as ss_019_shop_owners, 2026-12-11): only a phone linked to a shop can read or change its data.
-- Shop records (UPI ID, owner device, GSTIN) are read only through the app's server now.
drop policy if exists ss_read on public.ss_shops;

-- the 4-digit code another phone uses to join a shop, hashed; wrong tries lock it for a while
alter table public.ss_shops add column if not exists code_hash text;
alter table public.ss_shops add column if not exists code_fails int not null default 0;
alter table public.ss_shops add column if not exists code_locked_until timestamptz;

-- one row per phone allowed to run a shop: only a hash of the secret key is kept (see lib/server/owner.js)
create table if not exists public.ss_shop_keys (
  id bigserial primary key,
  shop_id uuid not null references public.ss_shops(id) on delete cascade,
  key_hash text not null unique,
  device text,
  created_at timestamptz not null default now(),
  last_used_at timestamptz
);
create index if not exists ss_shop_keys_shop on public.ss_shop_keys(shop_id);
alter table public.ss_shop_keys enable row level security;
drop policy if exists ss_server on public.ss_shop_keys;
create policy ss_server on public.ss_shop_keys for all to anon, authenticated using (ss_is_server()) with check (ss_is_server());
grant select, insert, update, delete on public.ss_shop_keys to anon, authenticated;
grant usage, select on sequence public.ss_shop_keys_id_seq to anon, authenticated;
