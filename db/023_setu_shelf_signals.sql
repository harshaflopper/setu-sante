-- What a shopkeeper keeps in his head about each item, kept for him: how much went in the last 7 and 30 days,
-- when it last sold, how many people within 3 km looked for it in 14 days; plus things looked for that he does not keep.
-- Security definer, so every part is guarded by ss_is_server() (only the Next.js server, with x-ss-key, gets rows).
create or replace function public.ss_shelf_signals(p_shop uuid)
returns table (item_id uuid, sold_7 numeric, sold_30 numeric, last_sold timestamptz, asked_14 int, name text, name_kn text, stocked boolean)
language sql stable security definer set search_path = public, extensions as $$
  with shop as (select location from ss_shops where id = p_shop and public.ss_is_server()),
  sold as (
    select l.item_id,
           sum(l.qty) filter (where s.created_at > now() - interval '7 days') as sold_7,
           sum(l.qty) filter (where s.created_at > now() - interval '30 days') as sold_30,
           max(s.created_at) as last_sold
    from ss_sale_lines l join ss_sales s on s.id = l.sale_id
    where s.shop_id = p_shop and l.item_id is not null and s.created_at > now() - interval '90 days' and public.ss_is_server()
    group by l.item_id),
  asked as (
    select q.item_id, count(*)::int as n
    from ss_searches q, shop
    where q.item_id is not null and q.created_at > now() - interval '14 days'
      and shop.location is not null and q.location is not null and extensions.st_dwithin(q.location, shop.location, 3000::float8)
    group by q.item_id)
  select coalesce(st.item_id, a.item_id), coalesce(sd.sold_7, 0), coalesce(sd.sold_30, 0), sd.last_sold, coalesce(a.n, 0),
         i.name, i.name_kn, st.item_id is not null
  from (select item_id from ss_stock where shop_id = p_shop and public.ss_is_server()) st
  full join asked a on a.item_id = st.item_id
  left join sold sd on sd.item_id = coalesce(st.item_id, a.item_id)
  join ss_items i on i.id = coalesce(st.item_id, a.item_id);
$$;
revoke all on function public.ss_shelf_signals(uuid) from public;
grant execute on function public.ss_shelf_signals(uuid) to anon, authenticated, service_role;
