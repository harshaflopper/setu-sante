-- Demand starts clean on 2026-12-12: everything before was sample data and testing on the old sample items.
drop policy if exists ss_real on public.ss_searches;
create policy ss_real on public.ss_searches as restrictive for select to anon, authenticated
  using (created_at >= '2026-12-12' and (device_id is null or device_id not like 'seed%'));
drop policy if exists ss_real on public.ss_requests;
create policy ss_real on public.ss_requests as restrictive for select to anon, authenticated using (created_at >= '2026-12-12');
drop policy if exists ss_real on public.ss_pulse;
create policy ss_real on public.ss_pulse as restrictive for select to anon, authenticated using (created_at >= '2026-12-12');
