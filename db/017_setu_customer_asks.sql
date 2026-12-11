-- ss_018: "Your asks" on the customer home (applied as ss_018_device_misses, then ss_018b with shop lat/lng/phone).
-- Things this phone looked for and did not find in the last days, and the nearest shop (to where they searched)
-- that has it in stock NOW. Invoker rights: searches and stock are server-only under RLS, so only the app server
-- (anon key + x-ss-key) gets rows; a plain anonymous call gets nothing.
drop function if exists public.ss_device_misses(text, int, int);
create function public.ss_device_misses(p_device text, p_days int default 14, p_radius int default 15000)
returns table(item_id uuid, name text, name_kn text, icon text, unit text, category text, searched_at timestamptz, times int,
              shop_id uuid, shop_name text, shop_name_kn text, landmark text, landmark_kn text, phone text,
              lat double precision, lng double precision, dist double precision)
language sql stable
set search_path to public, extensions
as $$
  with mine as (
    select s.item_id,
           max(s.created_at) at,
           count(*)::int times,
           (array_agg(s.found order by s.created_at desc))[1] last_found,
           (array_agg(coalesce(s.location, st_setsrid(st_makepoint(s.lng, s.lat), 4326)::geography) order by s.created_at desc))[1] loc
    from ss_searches s
    where s.device_id = p_device and s.item_id is not null
      and s.created_at > now() - make_interval(days => p_days)
    group by s.item_id
  )
  select i.id, i.name, i.name_kn, i.icon, i.unit, i.category, m.at, m.times,
         h.id, h.name, h.name_kn, h.landmark, h.landmark_kn, h.phone, h.lat, h.lng, h.d
  from mine m
  join ss_items i on i.id = m.item_id
  left join lateral (
    select sh.id, sh.name, sh.name_kn, sh.landmark, sh.landmark_kn, sh.phone, sh.lat, sh.lng, st_distance(sh.location, m.loc) d
    from ss_stock st join ss_shops sh on sh.id = st.shop_id
    where m.loc is not null and st.item_id = m.item_id and st.qty > 0 and st_dwithin(sh.location, m.loc, p_radius)
    order by sh.location <-> m.loc
    limit 1
  ) h on true
  where m.last_found is false
  order by m.at desc
  limit 8
$$;
revoke all on function public.ss_device_misses(text, int, int) from public;
grant execute on function public.ss_device_misses(text, int, int) to anon, authenticated, service_role;
