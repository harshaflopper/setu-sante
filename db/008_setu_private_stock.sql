-- Privacy: ss_stock is public (customers read it live through Realtime), so it must not carry the shop's
-- cost price, alert level or product photo (photos are also far too big for live messages).
-- They move to ss_stock_private, which only the server can read. Selling price stays public, but the
-- customer search hides it unless the shop agreed to show prices (ss_shops.show_prices).

create table if not exists public.ss_stock_private (
  shop_id uuid not null references public.ss_shops(id) on delete cascade,
  item_id uuid not null references public.ss_items(id) on delete cascade,
  cost_price numeric(12,2),
  low_level numeric(12,3),
  photo_url text,
  updated_at timestamptz not null default now(),
  primary key (shop_id, item_id)
);
alter table public.ss_stock_private enable row level security;
drop policy if exists ss_server on public.ss_stock_private;
create policy ss_server on public.ss_stock_private for all using (ss_is_server()) with check (ss_is_server());

insert into public.ss_stock_private(shop_id, item_id, cost_price, low_level, photo_url)
select shop_id, item_id, cost_price, low_level, photo_url from public.ss_stock
where cost_price is not null or low_level is not null or photo_url is not null
on conflict (shop_id, item_id) do nothing;

alter table public.ss_stock drop column if exists cost_price;
alter table public.ss_stock drop column if exists low_level;
alter table public.ss_stock drop column if exists photo_url;

-- confidence reads the alert level from the private table now
create or replace function public.ss_confidence(p_shop uuid, p_item uuid)
returns numeric language sql stable set search_path = public as $$
  select case when st.qty <= 0 then 0 else
    greatest(0, least(1,
      1.0
      - least(0.6, extract(epoch from now() - coalesce(st.confirmed_at, st.updated_at)) / 86400.0 / 30.0)
      - 0.35 * (select count(*) from ss_stock_reports r where r.shop_id = p_shop and r.item_id = p_item
                and r.kind = 'not_there' and r.created_at > coalesce(st.confirmed_at, st.updated_at))
      + 0.1 * (select count(*) from ss_stock_reports r where r.shop_id = p_shop and r.item_id = p_item
               and r.kind = 'was_there' and r.created_at > now() - interval '3 days')
      - case when pv.low_level is not null and st.qty <= pv.low_level then 0.15 else 0 end))
  end
  from ss_stock st left join ss_stock_private pv on pv.shop_id = st.shop_id and pv.item_id = st.item_id
  where st.shop_id = p_shop and st.item_id = p_item
$$;

-- add stock: public part to ss_stock, private part to ss_stock_private
create or replace function public.ss_add_stock(p jsonb)
returns jsonb language plpgsql set search_path = public, extensions as $$
declare
  v_shop uuid := (p->>'shop_id')::uuid; v_src text := coalesce(nullif(p->>'source', ''), 'photo');
  v_in uuid; v_line jsonb; v_item ss_items; v_new jsonb; v_qty numeric; v_old numeric; v_new_qty numeric;
  v_mode text; v_out jsonb := '[]'::jsonb; v_cost_total numeric := 0; v_slug text;
begin
  if not exists (select 1 from ss_shops where id = v_shop) then raise exception 'shop not found'; end if;
  insert into ss_stock_ins(shop_id, supplier, invoice_url, source)
  values (v_shop, p->>'supplier', p->>'invoice_url', v_src) returning id into v_in;

  for v_line in select * from jsonb_array_elements(coalesce(p->'lines', '[]'::jsonb)) loop
    v_item := null;
    if nullif(v_line->>'item_id', '') is not null then
      select * into v_item from ss_items where id = (v_line->>'item_id')::uuid;
    end if;
    if v_item.id is null and v_line ? 'new_item' then
      v_new := v_line->'new_item';
      v_slug := trim(both '-' from lower(regexp_replace(coalesce(v_new->>'name', 'item'), '[^a-zA-Z0-9]+', '-', 'g')))
                || '-' || substr(md5(random()::text), 1, 5);
      insert into ss_items(slug, name, name_kn, aliases, category, unit, brand, size, gst_rate, hsn, created_by_shop, verified, icon)
      values (v_slug, v_new->>'name', v_new->>'name_kn',
              coalesce(array(select jsonb_array_elements_text(v_new->'aliases')), '{}'),
              coalesce(nullif(v_new->>'category', ''), 'general'), coalesce(nullif(v_new->>'unit', ''), 'pc'),
              v_new->>'brand', v_new->>'size', coalesce((v_new->>'gst_rate')::numeric, 0), v_new->>'hsn', v_shop, false, v_new->>'icon')
      returning * into v_item;
    end if;
    if v_item.id is null then continue; end if;

    v_mode := coalesce(nullif(v_line->>'mode', ''), 'add');
    v_qty := ss_convert(coalesce((v_line->>'qty')::numeric, 0), coalesce(nullif(v_line->>'unit', ''), v_item.unit), v_item.unit);
    select qty into v_old from ss_stock where shop_id = v_shop and item_id = v_item.id;
    v_new_qty := case when v_mode = 'set' then v_qty else greatest(coalesce(v_old, 0), 0) + v_qty end;

    insert into ss_stock(shop_id, item_id, qty, price, mrp, source, confirmed_at)
    values (v_shop, v_item.id, v_new_qty,
            coalesce((v_line->>'price')::numeric, (v_line->>'mrp')::numeric, v_item.mrp),
            coalesce((v_line->>'mrp')::numeric, v_item.mrp), v_src, now())
    on conflict (shop_id, item_id) do update set
      qty = v_new_qty,
      price = coalesce((v_line->>'price')::numeric, ss_stock.price, (v_line->>'mrp')::numeric),
      mrp = coalesce((v_line->>'mrp')::numeric, ss_stock.mrp),
      source = v_src, updated_at = now(), confirmed_at = now();

    if (v_line->>'cost_price') is not null or (v_line->>'low_level') is not null or nullif(v_line->>'photo_url', '') is not null then
      insert into ss_stock_private(shop_id, item_id, cost_price, low_level, photo_url)
      values (v_shop, v_item.id, (v_line->>'cost_price')::numeric, (v_line->>'low_level')::numeric, nullif(v_line->>'photo_url', ''))
      on conflict (shop_id, item_id) do update set
        cost_price = coalesce(excluded.cost_price, ss_stock_private.cost_price),
        low_level = coalesce(excluded.low_level, ss_stock_private.low_level),
        photo_url = coalesce(excluded.photo_url, ss_stock_private.photo_url),
        updated_at = now();
    end if;

    insert into ss_stock_events(shop_id, item_id, delta, source, ref_id)
    values (v_shop, v_item.id, v_new_qty - coalesce(v_old, 0), 'stock_in', v_in);

    if nullif(v_line->>'expiry', '') is not null or (v_line->>'cost_price') is not null then
      insert into ss_batches(shop_id, item_id, qty, expiry, cost_price, mrp, stock_in_id)
      values (v_shop, v_item.id, v_qty, nullif(v_line->>'expiry', '')::date, (v_line->>'cost_price')::numeric,
              (v_line->>'mrp')::numeric, v_in);
    end if;
    v_cost_total := v_cost_total + coalesce((v_line->>'cost_price')::numeric * v_qty, 0);

    v_out := v_out || jsonb_build_object('item_id', v_item.id, 'name', v_item.name, 'name_kn', v_item.name_kn,
      'unit', v_item.unit, 'before', coalesce(v_old, 0), 'after', v_new_qty, 'new_item', not v_item.verified);
  end loop;

  update ss_stock_ins set lines = jsonb_array_length(v_out), total_cost = nullif(v_cost_total, 0) where id = v_in;
  return jsonb_build_object('id', v_in, 'lines', v_out);
end $$;

drop function if exists public.ss_inventory(uuid);
create function public.ss_inventory(p_shop uuid)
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
         st.qty, st.price, pv.cost_price, coalesce(st.mrp, i.mrp), pv.low_level,
         round(coalesce(s.q, 0) / 14.0, 3),
         case when coalesce(s.q, 0) > 0 then round(greatest(st.qty, 0) / (s.q / 14.0), 1) end,
         round(ss_confidence(p_shop, st.item_id), 2),
         x.expiry,
         (pv.photo_url is not null or i.photo_url is not null),
         not i.verified,
         st.confirmed_at, st.updated_at
  from ss_stock st
  join ss_items i on i.id = st.item_id
  left join ss_stock_private pv on pv.shop_id = st.shop_id and pv.item_id = st.item_id
  left join sold s on s.item_id = st.item_id
  left join exp x on x.item_id = st.item_id
  where st.shop_id = p_shop
$$;
revoke all on function public.ss_inventory(uuid) from public;
grant execute on function public.ss_inventory(uuid) to anon, authenticated, service_role;

-- customer search: price only when the shop agreed to show prices
create or replace function public.ss_search_nearby(p_item uuid, p_lat double precision, p_lng double precision, p_radius integer default 15000)
returns table(shop_id uuid, slug text, name text, name_kn text, category text, landmark text, landmark_kn text, village text,
              lat double precision, lng double precision, phone text, upi_id text, opens time, closes time,
              qty numeric, price numeric, updated_at timestamptz, source text, distance_m double precision)
language sql stable set search_path = public, extensions as $$
  with me as (select st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography g)
  select s.id, s.slug, s.name, s.name_kn, s.category, s.landmark, s.landmark_kn, s.village, s.lat, s.lng,
         s.phone, s.upi_id, s.opens, s.closes, st.qty, case when s.show_prices then st.price end, st.updated_at, st.source,
         st_distance(s.location, me.g) as distance_m
  from ss_stock st join ss_shops s on s.id = st.shop_id, me
  where st.item_id = p_item and st.qty > 0 and st_dwithin(s.location, me.g, p_radius)
  order by distance_m
$$;
