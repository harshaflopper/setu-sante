-- On a tie, an item a listed shop actually keeps beats an old catalogue item nobody stocks ("tata salt" -> Tata Salt).
-- (same body as applied migration setu_match_prefers_stocked; ordering: score, exact name, stocked, name)
CREATE OR REPLACE FUNCTION public.ss_match_items(q text, lim integer DEFAULT 5)
 RETURNS TABLE(id uuid, slug text, name text, name_kn text, unit text, category text, gst_rate numeric, mrp numeric, icon text, score real)
 LANGUAGE sql STABLE SET search_path TO 'public', 'extensions'
AS $function$
  with qq as (select lower(trim(q)) as t),
  scored as (
    select i.*,
      (select max(length(a)) from unnest(i.aliases || array[lower(i.name), coalesce(i.name_kn, '')]) a
        where lower(a) = (select t from qq)) as exact_len,
      (select max(length(a)) from unnest(i.aliases || array[lower(i.name), coalesce(i.name_kn, '')]) a
        where length(a) > 2 and (position(lower(a) in (select t from qq)) > 0
                              or position((select t from qq) in lower(a)) > 0)) as contain_len,
      word_similarity((select t from qq), i.search_text) as ws,
      exists (select 1 from ss_stock st join ss_shops sh on sh.id = st.shop_id where st.item_id = i.id and sh.listed and st.qty > 0) as stocked,
      lower(i.name) = (select t from qq) as name_exact
    from ss_items i
  )
  select s.id, s.slug, s.name, s.name_kn, s.unit, s.category, s.gst_rate, s.mrp, s.icon,
    (case when s.exact_len is not null then 1.0
          when s.contain_len is not null then 0.6 + least(0.39, s.contain_len / 40.0)
          else s.ws end)::real as score
  from scored s
  where s.exact_len is not null or s.contain_len is not null or s.ws > 0.35
  order by score desc, s.name_exact desc, s.stocked desc, s.name
  limit lim
$function$;
