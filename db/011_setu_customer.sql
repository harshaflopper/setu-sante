-- 011: customer side.
-- 1. A public live feed (ss_pulse) that carries no personal data: catalogue item names only, location rounded
--    to about 500 m, and a one-way hash instead of the phone's device id.
-- 2. Searches, notifications and reservations become server-only (they hold device ids, exact
--    locations and customer names). Realtime now runs on ss_pulse.
-- 3. Search results carry the stock confidence so customers see "sure / call first", never exact counts.

create table if not exists ss_pulse (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('search', 'note', 'resv')),
  item_id uuid,
  item_name text,
  item_name_kn text,
  item_icon text,
  found boolean,
  shop_id uuid,
  lat double precision,
  lng double precision,
  to_key text,
  created_at timestamptz not null default now()
);
create index if not exists ss_pulse_created on ss_pulse (created_at desc);
alter table ss_pulse enable row level security;
drop policy if exists ss_read on ss_pulse;
drop policy if exists ss_server on ss_pulse;
create policy ss_read on ss_pulse for select using (true);
create policy ss_server on ss_pulse for all using (ss_is_server()) with check (ss_is_server());
grant select on ss_pulse to anon, authenticated;
grant all on ss_pulse to service_role;
alter publication supabase_realtime add table ss_pulse;

-- the same hash is computed in the browser (lib/client.js deviceKey)
create or replace function ss_device_key(d text) returns text
language sql immutable set search_path = public, extensions as $$
  select case when d is null then null else substr(encode(sha256(convert_to('ss:' || d, 'utf8')), 'hex'), 1, 32) end
$$;

create or replace function ss_pulse_search() returns trigger
language plpgsql security definer set search_path = public as $$
declare it record;
begin
  select name, name_kn, icon into it from ss_items where id = new.item_id;
  insert into ss_pulse (kind, item_id, item_name, item_name_kn, item_icon, found, lat, lng)
  values ('search', new.item_id, it.name, it.name_kn, it.icon, new.found,
          round(new.lat::numeric * 200) / 200, round(new.lng::numeric * 200) / 200);
  delete from ss_pulse where created_at < now() - interval '3 days';
  return null;
end $$;

create or replace function ss_pulse_note() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into ss_pulse (kind, shop_id, item_id, to_key) values ('note', new.shop_id, new.item_id, ss_device_key(new.device_id));
  return null;
end $$;

create or replace function ss_pulse_resv() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.status is not distinct from old.status then return null; end if;
  insert into ss_pulse (kind, shop_id, item_id, to_key) values ('resv', new.shop_id, new.item_id, ss_device_key(new.device_id));
  return null;
end $$;

drop trigger if exists ss_pulse_search on ss_searches;
create trigger ss_pulse_search after insert on ss_searches for each row execute function ss_pulse_search();
drop trigger if exists ss_pulse_note on ss_notifications;
create trigger ss_pulse_note after insert on ss_notifications for each row execute function ss_pulse_note();
drop trigger if exists ss_pulse_resv on ss_reservations;
create trigger ss_pulse_resv after insert or update on ss_reservations for each row execute function ss_pulse_resv();

revoke all on function ss_pulse_search() from public, anon, authenticated;
revoke all on function ss_pulse_note() from public, anon, authenticated;
revoke all on function ss_pulse_resv() from public, anon, authenticated;

-- lock the personal tables to the server
drop policy if exists ss_read on ss_searches;
drop policy if exists ss_read on ss_notifications;
drop policy if exists ss_read on ss_reservations;
alter publication supabase_realtime drop table ss_searches;
alter publication supabase_realtime drop table ss_notifications;
alter publication supabase_realtime drop table ss_reservations;

-- search results with confidence
drop function if exists ss_search_nearby(uuid, double precision, double precision, integer);
create function ss_search_nearby(p_item uuid, p_lat double precision, p_lng double precision, p_radius integer default 15000)
returns table (shop_id uuid, slug text, name text, name_kn text, category text, landmark text, landmark_kn text, village text,
  lat double precision, lng double precision, phone text, opens time, closes time, qty numeric, price numeric,
  updated_at timestamptz, source text, distance_m double precision, confidence numeric)
language sql stable set search_path = public, extensions as $$
  with me as (select st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography g)
  select s.id, s.slug, s.name, s.name_kn, s.category, s.landmark, s.landmark_kn, s.village, s.lat, s.lng,
         s.phone, s.opens, s.closes, st.qty, case when s.show_prices then st.price end, st.updated_at, st.source,
         st_distance(s.location, me.g), ss_confidence(s.id, p_item)
  from ss_stock st join ss_shops s on s.id = st.shop_id, me
  where st.item_id = p_item and st.qty > 0 and st_dwithin(s.location, me.g, p_radius)
  order by 18
$$;
grant execute on function ss_search_nearby(uuid, double precision, double precision, integer) to anon, authenticated, service_role;
