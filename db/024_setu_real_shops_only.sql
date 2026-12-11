-- Only real shops are shown (New Chandru Metal Stores and the SIT Back Gate shops). The early sample shops
-- stay in the database but are hidden from every read: listed = false. Seeded sample searches are hidden too.
alter table public.ss_shops add column if not exists listed boolean not null default true;
update public.ss_shops set listed = false where created_via = 'seed';
drop policy if exists ss_listed on public.ss_shops;
create policy ss_listed on public.ss_shops as restrictive for select to anon, authenticated using (listed);
drop policy if exists ss_listed on public.ss_stock;
create policy ss_listed on public.ss_stock as restrictive for select to anon, authenticated
  using (exists (select 1 from public.ss_shops s where s.id = ss_stock.shop_id and s.listed));
drop policy if exists ss_listed on public.ss_pulse;
create policy ss_listed on public.ss_pulse as restrictive for select to anon, authenticated
  using (shop_id is null or exists (select 1 from public.ss_shops s where s.id = ss_pulse.shop_id and s.listed));
drop policy if exists ss_real on public.ss_searches;
create policy ss_real on public.ss_searches as restrictive for select to anon, authenticated
  using (device_id is null or (device_id not like 'seed%' and device_id not like 'demo%'));
