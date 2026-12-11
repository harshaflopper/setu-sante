-- 016: shop newspaper data (applied as ss_013_paper_rates and ss_013b_paper_sales_from_bills)

-- Today's rates box: this shop's price next to the lowest and highest price at nearby shops that
-- show their prices to customers anyway. Runs with the caller's rights, so stock stays server-only.
create or replace function public.ss_paper_rates(p_shop uuid, p_radius int default 5000, p_limit int default 8)
returns jsonb
language sql stable
set search_path to public, extensions
as $$
  with me as (select location from ss_shops where id = p_shop),
  mine as (select item_id, price from ss_stock where shop_id = p_shop and price > 0),
  near as (
    select st.item_id, st.price, st.shop_id
    from ss_stock st join ss_shops s on s.id = st.shop_id cross join me
    where st.shop_id <> p_shop and s.show_prices and st.price > 0 and st.qty > 0
      and st_dwithin(s.location, me.location, p_radius)),
  agg as (
    select n.item_id, min(n.price) lo, max(n.price) hi, count(distinct n.shop_id) shops
    from near n where n.item_id in (select item_id from mine) group by n.item_id),
  pop as (
    select l.item_id, count(*) c from ss_sale_lines l join ss_sales s on s.id = l.sale_id
    where s.shop_id = p_shop and s.created_at > now() - interval '30 days' and l.item_id is not null
    group by 1),
  pick as (
    select a.item_id, i.name, i.name_kn, i.unit, i.icon, m.price mine, a.lo, a.hi, a.shops, coalesce(p.c, 0) pop
    from agg a join mine m using (item_id) join ss_items i on i.id = a.item_id left join pop p using (item_id)
    order by coalesce(p.c, 0) desc, i.name limit p_limit)
  select coalesce(jsonb_agg(to_jsonb(pick) order by pop desc, name), '[]'::jsonb) from pick;
$$;

-- Top sellers come from the bills themselves (every billed line), not from stock events.
create or replace function public.ss_paper_sales(p_shop uuid, p_days integer default 7)
returns jsonb
language sql stable
set search_path to public
as $function$
  with per_day as (
    select (s.created_at at time zone 'Asia/Kolkata')::date as d_day, sum(s.total) as d_total, count(*) as d_bills
    from ss_sales s where s.shop_id = p_shop and s.created_at > now() - make_interval(days => p_days + 1)
    group by 1),
  tops as (
    select l.item_id, i.name, i.name_kn, i.unit, sum(l.qty) as q, count(*) as bills
    from ss_sale_lines l join ss_sales s on s.id = l.sale_id join ss_items i on i.id = l.item_id
    where s.shop_id = p_shop and s.created_at > now() - make_interval(days => p_days)
    group by 1, 2, 3, 4 order by 6 desc limit 6)
  select jsonb_build_object(
    'days', coalesce((select jsonb_agg(jsonb_build_object('day', d_day, 'total', d_total, 'bills', d_bills) order by d_day) from per_day), '[]'::jsonb),
    'top', coalesce((select jsonb_agg(jsonb_build_object('item_id', item_id, 'name', name, 'name_kn', name_kn, 'unit', unit, 'qty', q, 'bills', bills) order by bills desc) from tops), '[]'::jsonb));
$function$;

-- Village name in Kannada, for the newspaper's edition line and datelines (applied as ss_016_village_kn).
alter table ss_shops add column if not exists village_kn text;
update ss_shops set village_kn = case village
  when 'Tumakuru' then 'ತುಮಕೂರು'
  when 'Kyatasandra' then 'ಕ್ಯಾತಸಂದ್ರ'
  when 'Kallahalli' then 'ಕಲ್ಲಹಳ್ಳಿ'
  else village_kn end
where village_kn is null;

-- Named places closest to a point, for a shop's "next to ___" landmark (applied as ss_017_near_landmarks).
create or replace function public.ss_near_landmarks(p_lat double precision, p_lng double precision, p_radius int default 400)
returns table(kind text, name text, name_kn text, dist double precision)
language sql stable
set search_path to public, extensions
as $$
  with p as (select st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography g)
  select distinct on (l.name) l.kind, l.name, l.name_kn, st_distance(l.location, p.g) dist
  from ss_landmarks l, p
  where st_dwithin(l.location, p.g, p_radius) and l.kind <> 'place'
  order by l.name, dist
$$;
revoke all on function public.ss_near_landmarks(double precision, double precision, int) from public;
grant execute on function public.ss_near_landmarks(double precision, double precision, int) to anon, authenticated, service_role;
