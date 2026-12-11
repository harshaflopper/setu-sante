-- ss_012: shop prices and exact stock counts are no longer public.
-- ss_stock becomes server-only (the app reads it through API routes, which honour show_prices).
-- Browsers get live stock changes through the anonymous ss_pulse feed: which shop, which item,
-- in stock or not. No price, no count.

alter table ss_pulse drop constraint if exists ss_pulse_kind_check;
alter table ss_pulse add constraint ss_pulse_kind_check check (kind in ('search','note','resv','stock'));

create or replace function ss_pulse_stock() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if tg_op = 'UPDATE' and new.qty is not distinct from old.qty then return new; end if;
  insert into ss_pulse (kind, item_id, item_name, item_name_kn, item_icon, found, shop_id, lat, lng)
  select 'stock', i.id, i.name, i.name_kn, i.icon, coalesce(new.qty, 0) > 0, s.id, s.lat, s.lng
  from ss_items i, ss_shops s where i.id = new.item_id and s.id = new.shop_id;
  return new;
end $$;

drop trigger if exists ss_pulse_stock on ss_stock;
create trigger ss_pulse_stock after insert or update of qty on ss_stock
  for each row execute function ss_pulse_stock();

drop policy if exists ss_read on ss_stock;
do $$ begin
  if exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = 'ss_stock') then
    alter publication supabase_realtime drop table ss_stock;
  end if;
end $$;
