-- 019 (applied as ss_020_shop_requests, 2026-12-11): a shop joins by asking, and the Setu Sante team approves it.
-- Nobody can make a shop by themselves: the request is private until the team checks the owner and the place.

create table if not exists public.ss_shop_requests (
  id uuid primary key default gen_random_uuid(),
  status text not null default 'waiting' check (status in ('waiting', 'approved', 'rejected', 'cancelled')),
  name text not null,
  name_kn text,
  category text not null default 'kirana' check (category in ('kirana','medical','hardware','electrical','agri','general')),
  phone text not null check (phone ~ '^[6-9][0-9]{9}$'),
  lat double precision not null,
  lng double precision not null,
  accuracy_m int,
  landmark text,
  landmark_kn text,
  photo text,                  -- the signboard photo (small JPEG, data URL)
  device text,                 -- the phone that asked
  ticket_hash text not null,   -- the asking phone keeps a secret ticket; only its hash is here
  shop_id uuid references public.ss_shops(id) on delete set null,
  handed_over_at timestamptz,  -- when the asking phone picked up its owner key
  note text,                   -- why it was rejected, or a team note
  created_at timestamptz not null default now(),
  decided_at timestamptz
);
create index if not exists ss_shop_requests_status on public.ss_shop_requests(status, created_at desc);
alter table public.ss_shop_requests enable row level security;
drop policy if exists ss_server on public.ss_shop_requests;
create policy ss_server on public.ss_shop_requests for all to anon, authenticated using (ss_is_server()) with check (ss_is_server());
grant select, insert, update, delete on public.ss_shop_requests to anon, authenticated;

-- the shop's front photo (its signboard), shown to customers
alter table public.ss_shops add column if not exists photo_url text;
