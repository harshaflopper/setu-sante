-- Inventory read model for the shop app: one row per stocked item with what a shopkeeper
-- actually thinks in: how many left, how many days that lasts, is it still true, when it expires.
create or replace function public.ss_inventory(p_shop uuid)
returns table(item_id uuid, slug text, name text, name_kn text, category text, unit text, icon text, brand text, size text,
              qty numeric, price numeric, cost_price numeric, mrp numeric, low_level numeric,
              per_day numeric, days_left numeric, confidence numeric, expiry date,
              has_photo boolean, is_new boolean, confirmed_at timestamptz, updated_at timestamptz)
language sql stable set search_path = public as $$
  with sold as (
    select e.item_id, sum(-e.delta) as q
    from ss_stock_events e
    where e.shop_id = p_shop and e.source = 'sale' and e.created_at > now() - interval '14 days'
    group by e.item_id),
  exp as (
    select b.item_id, min(b.expiry) as expiry
    from ss_batches b where b.shop_id = p_shop and b.expiry is not null and b.expiry >= current_date - 30
    group by b.item_id)
  select st.item_id, i.slug, i.name, i.name_kn, i.category, i.unit, i.icon, i.brand, i.size,
         st.qty, st.price, st.cost_price, coalesce(st.mrp, i.mrp), st.low_level,
         round(coalesce(s.q, 0) / 14.0, 3) as per_day,
         case when coalesce(s.q, 0) > 0 then round(greatest(st.qty, 0) / (s.q / 14.0), 1) end as days_left,
         round(ss_confidence(p_shop, st.item_id), 2),
         x.expiry,
         (st.photo_url is not null or i.photo_url is not null),
         not i.verified,
         st.confirmed_at, st.updated_at
  from ss_stock st
  join ss_items i on i.id = st.item_id
  left join sold s on s.item_id = st.item_id
  left join exp x on x.item_id = st.item_id
  where st.shop_id = p_shop
$$;
revoke all on function public.ss_inventory(uuid) from public;
grant execute on function public.ss_inventory(uuid) to anon, authenticated, service_role;
