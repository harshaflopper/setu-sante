-- ss_014: "what you can get around here" for the customer home.
-- Per catalogue item: how many shops within the radius have it in stock and how far the nearest is.
-- Counts only (no price, no quantity). SECURITY INVOKER: RLS on ss_stock (ss_is_server, see 003) decides what it can
-- count, so only the app server (anon key + x-ss-key) gets real numbers; a plain anonymous call gets zero everywhere.
create or replace function ss_items_near(p_lat double precision, p_lng double precision, p_radius integer default 15000)
returns table(item_id uuid, slug text, name text, name_kn text, icon text, category text, unit text, shops bigint, nearest_m double precision)
language sql stable set search_path = public, extensions as $$
  with me as (select st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography g),
  near as (select s.id, st_distance(s.location, me.g) d from ss_shops s, me where st_dwithin(s.location, me.g, p_radius)),
  have as (select st.item_id, count(*) n, min(near.d) d from ss_stock st join near on near.id = st.shop_id where st.qty > 0 group by st.item_id)
  select i.id, i.slug, i.name, i.name_kn, i.icon, i.category, i.unit, coalesce(have.n, 0), have.d
  from ss_items i left join have on have.item_id = i.id
$$;
revoke all on function ss_items_near(double precision, double precision, integer) from public;
grant execute on function ss_items_near(double precision, double precision, integer) to anon, authenticated, service_role;
