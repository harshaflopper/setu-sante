-- Setu Sante functions. Called only from the server (service role); anon cannot execute them.

create or replace function public.ss_convert(q numeric, from_u text, to_u text) returns numeric
language sql immutable as $$
  select case
    when from_u is null or to_u is null or from_u = to_u then q
    when from_u = 'g'    and to_u = 'kg'   then q / 1000
    when from_u = 'kg'   and to_u = 'g'    then q * 1000
    when from_u = 'ml'   and to_u = 'l'    then q / 1000
    when from_u = 'l'    and to_u = 'ml'   then q * 1000
    when from_u = 'ft'   and to_u = 'inch' then q * 12
    when from_u = 'inch' and to_u = 'ft'   then q / 12
    when from_u = 'ft'   and to_u = 'm'    then q * 0.3048
    when from_u = 'm'    and to_u = 'ft'   then q / 0.3048
    else q end
$$;

-- --------------------------------------------------------------- item matching (English, Kannada, Kanglish)
create or replace function public.ss_match_items(q text, lim int default 5)
returns table(id uuid, slug text, name text, name_kn text, unit text, category text,
              gst_rate numeric, mrp numeric, icon text, score real)
language sql stable set search_path = public, extensions as $$
  with qq as (select lower(trim(q)) as t),
  scored as (
    select i.*,
      (select max(length(a)) from unnest(i.aliases || array[lower(i.name), coalesce(i.name_kn, '')]) a
        where lower(a) = (select t from qq)) as exact_len,
      (select max(length(a)) from unnest(i.aliases || array[lower(i.name), coalesce(i.name_kn, '')]) a
        where length(a) > 2 and (position(lower(a) in (select t from qq)) > 0
                              or position((select t from qq) in lower(a)) > 0)) as contain_len,
      word_similarity((select t from qq), i.search_text) as ws
    from ss_items i
  )
  select s.id, s.slug, s.name, s.name_kn, s.unit, s.category, s.gst_rate, s.mrp, s.icon,
    (case when s.exact_len is not null then 1.0
          when s.contain_len is not null then 0.6 + least(0.39, s.contain_len / 40.0)
          else s.ws end)::real as score
  from scored s
  where s.exact_len is not null or s.contain_len is not null or s.ws > 0.35
  order by score desc, s.name
  limit lim
$$;

-- --------------------------------------------------------------- customer search
create or replace function public.ss_search_nearby(p_item uuid, p_lat double precision, p_lng double precision,
                                                   p_radius int default 15000)
returns table(shop_id uuid, slug text, name text, name_kn text, category text, landmark text, landmark_kn text,
              village text, lat double precision, lng double precision, phone text, upi_id text,
              opens time, closes time, qty numeric, price numeric, updated_at timestamptz, source text,
              distance_m double precision)
language sql stable set search_path = public, extensions as $$
  with me as (select st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography g)
  select s.id, s.slug, s.name, s.name_kn, s.category, s.landmark, s.landmark_kn, s.village, s.lat, s.lng,
         s.phone, s.upi_id, s.opens, s.closes, st.qty, st.price, st.updated_at, st.source,
         st_distance(s.location, me.g) as distance_m
  from ss_stock st join ss_shops s on s.id = st.shop_id, me
  where st.item_id = p_item and st.qty > 0 and st_dwithin(s.location, me.g, p_radius)
  order by distance_m
$$;

create or replace function public.ss_shops_near(p_lat double precision, p_lng double precision, p_radius int default 15000)
returns table(id uuid, slug text, name text, name_kn text, category text, landmark text, landmark_kn text,
              village text, lat double precision, lng double precision, phone text, opens time, closes time,
              items_in_stock bigint, distance_m double precision)
language sql stable set search_path = public, extensions as $$
  with me as (select st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography g)
  select s.id, s.slug, s.name, s.name_kn, s.category, s.landmark, s.landmark_kn, s.village, s.lat, s.lng,
         s.phone, s.opens, s.closes,
         (select count(*) from ss_stock st where st.shop_id = s.id and st.qty > 0),
         st_distance(s.location, me.g)
  from ss_shops s, me
  where st_dwithin(s.location, me.g, p_radius)
  order by 15
$$;

-- --------------------------------------------------------------- ask nearby shops
create or replace function public.ss_ask_shops(p_item uuid, p_lat double precision, p_lng double precision, p_device text)
returns jsonb language plpgsql set search_path = public, extensions as $$
declare
  v_req uuid; v_new int; v_asks int; v_shops int;
  me geography := st_setsrid(st_makepoint(p_lng, p_lat), 4326)::geography;
begin
  select r.id into v_req from ss_requests r
   where r.item_id = p_item and r.status = 'open' and st_dwithin(r.location, me, 3000)
   order by st_distance(r.location, me) limit 1;
  if v_req is null then
    insert into ss_requests(item_id, lat, lng, asks) values (p_item, p_lat, p_lng, 0) returning id into v_req;
  end if;
  insert into ss_request_members(request_id, device_id) values (v_req, p_device) on conflict do nothing;
  get diagnostics v_new = row_count;
  update ss_requests set asks = (select count(*) from ss_request_members m where m.request_id = v_req)
   where id = v_req returning asks into v_asks;
  select count(*) into v_shops from ss_shops s where st_dwithin(s.location, me, 10000);
  return jsonb_build_object('request_id', v_req, 'asks', v_asks, 'shops_nearby', v_shops, 'joined', v_new > 0);
end $$;

-- --------------------------------------------------------------- bill (one transaction, GST aware)
create or replace function public.ss_commit_sale(p jsonb) returns jsonb
language plpgsql set search_path = public, extensions as $$
declare
  v_shop ss_shops; v_sale uuid; v_no int; v_mode text; v_doc text; v_line jsonb; v_item ss_items;
  v_qty numeric; v_rate numeric; v_amount numeric; v_gst numeric; v_taxable numeric; v_tax numeric;
  t_total numeric := 0; t_taxable numeric := 0; t_tax numeric := 0; v_cust uuid; v_conv numeric;
  v_unit text; v_item_id uuid; v_cgst numeric;
begin
  select * into v_shop from ss_shops where id = (p->>'shop_id')::uuid;
  if not found then raise exception 'shop not found'; end if;
  v_mode := coalesce(nullif(p->>'payment_mode', ''), 'cash');
  v_doc := case v_shop.gst_mode when 'regular' then 'tax_invoice' when 'composition' then 'bill_of_supply' else 'bill' end;
  select coalesce(max(bill_no), 0) + 1 into v_no from ss_sales where shop_id = v_shop.id;

  if v_mode = 'khata' then
    if coalesce(trim(p->>'customer_name'), '') = '' then raise exception 'khata needs a customer name'; end if;
    insert into ss_customers(shop_id, name, phone) values (v_shop.id, trim(p->>'customer_name'), nullif(p->>'customer_phone', ''))
    on conflict (shop_id, name) do update set phone = coalesce(excluded.phone, ss_customers.phone)
    returning id into v_cust;
  end if;

  insert into ss_sales(shop_id, bill_no, customer_id, customer_name, payment_mode, source, chit_url, doc_type)
  values (v_shop.id, v_no, v_cust, nullif(trim(p->>'customer_name'), ''), v_mode,
          coalesce(nullif(p->>'source', ''), 'manual'), p->>'chit_url', v_doc)
  returning id into v_sale;

  for v_line in select * from jsonb_array_elements(coalesce(p->'lines', '[]'::jsonb)) loop
    v_item_id := nullif(v_line->>'item_id', '')::uuid;
    v_item := null;
    v_qty := coalesce((v_line->>'qty')::numeric, 1);
    v_rate := coalesce((v_line->>'rate')::numeric, 0);
    v_unit := coalesce(nullif(v_line->>'unit', ''), 'pc');
    v_amount := round(v_qty * v_rate, 2);
    v_gst := coalesce((v_line->>'gst_rate')::numeric, 0);
    if v_item_id is not null then
      select * into v_item from ss_items where id = v_item_id;
      v_gst := v_item.gst_rate;
    end if;
    if v_shop.gst_mode = 'regular' then
      v_taxable := round(v_amount / (1 + v_gst / 100), 2);
      v_tax := v_amount - v_taxable;
    else
      v_taxable := v_amount; v_tax := 0;
    end if;
    insert into ss_sale_lines(sale_id, item_id, name, qty, unit, rate, amount, gst_rate, taxable, tax)
    values (v_sale, v_item_id, coalesce(v_line->>'name', v_item.name, 'Item'), v_qty, v_unit, v_rate, v_amount,
            v_gst, v_taxable, v_tax);
    t_total := t_total + v_amount; t_taxable := t_taxable + v_taxable; t_tax := t_tax + v_tax;

    if v_item_id is not null then
      v_conv := ss_convert(v_qty, v_unit, v_item.unit);
      update ss_stock set qty = qty - v_conv, source = 'sale', updated_at = now()
       where shop_id = v_shop.id and item_id = v_item_id;
      if not found then
        insert into ss_stock(shop_id, item_id, qty, price, source) values (v_shop.id, v_item_id, -v_conv, v_rate, 'sale');
      end if;
      insert into ss_stock_events(shop_id, item_id, delta, source, ref_id) values (v_shop.id, v_item_id, -v_conv, 'sale', v_sale);
    end if;
  end loop;

  v_cgst := round(t_tax / 2, 2);
  update ss_sales set taxable = t_taxable, cgst = v_cgst, sgst = t_tax - v_cgst, total = t_total where id = v_sale;

  if v_mode = 'khata' then
    update ss_customers set balance = balance + t_total where id = v_cust;
    insert into ss_khata_entries(shop_id, customer_id, amount, note, sale_id)
    values (v_shop.id, v_cust, t_total, 'Bill #' || v_no, v_sale);
  end if;

  return (select jsonb_build_object(
    'id', s.id, 'bill_no', s.bill_no, 'doc_type', s.doc_type, 'payment_mode', s.payment_mode,
    'customer_name', s.customer_name, 'taxable', s.taxable, 'cgst', s.cgst, 'sgst', s.sgst, 'total', s.total,
    'created_at', s.created_at,
    'shop', jsonb_build_object('name', v_shop.name, 'upi_id', v_shop.upi_id, 'gstin', v_shop.gstin,
                               'gst_mode', v_shop.gst_mode, 'landmark', v_shop.landmark, 'village', v_shop.village),
    'lines', (select coalesce(jsonb_agg(jsonb_build_object('name', l.name, 'qty', l.qty, 'unit', l.unit, 'rate', l.rate,
              'amount', l.amount, 'gst_rate', l.gst_rate, 'taxable', l.taxable, 'tax', l.tax)), '[]'::jsonb)
              from ss_sale_lines l where l.sale_id = s.id))
    from ss_sales s where s.id = v_sale);
end $$;

-- --------------------------------------------------------------- stock in (wholesaler bill)
create or replace function public.ss_stock_in(p jsonb) returns jsonb
language plpgsql set search_path = public, extensions as $$
declare v_shop uuid := (p->>'shop_id')::uuid; v_in uuid; v_line jsonb; v_item ss_items; v_conv numeric; n int := 0;
begin
  insert into ss_stock_ins(shop_id, supplier, invoice_url) values (v_shop, p->>'supplier', p->>'invoice_url') returning id into v_in;
  for v_line in select * from jsonb_array_elements(coalesce(p->'lines', '[]'::jsonb)) loop
    select * into v_item from ss_items where id = (v_line->>'item_id')::uuid;
    if not found then continue; end if;
    v_conv := ss_convert(coalesce((v_line->>'qty')::numeric, 0), coalesce(nullif(v_line->>'unit', ''), v_item.unit), v_item.unit);
    insert into ss_stock(shop_id, item_id, qty, price, source)
    values (v_shop, v_item.id, v_conv, coalesce((v_line->>'price')::numeric, v_item.mrp), 'stock_in')
    on conflict (shop_id, item_id) do update
      set qty = ss_stock.qty + excluded.qty,
          price = coalesce((v_line->>'price')::numeric, ss_stock.price),
          source = 'stock_in', updated_at = now();
    insert into ss_stock_events(shop_id, item_id, delta, source, ref_id) values (v_shop, v_item.id, v_conv, 'stock_in', v_in);
    n := n + 1;
  end loop;
  update ss_stock_ins set lines = n where id = v_in;
  return jsonb_build_object('id', v_in, 'lines', n);
end $$;

-- set a stock level directly (voice: "sugar is finished", stock check confirmations)
create or replace function public.ss_set_stock(p_shop uuid, p_item uuid, p_qty numeric, p_price numeric default null,
                                               p_source text default 'manual')
returns void language plpgsql set search_path = public, extensions as $$
declare v_old numeric;
begin
  select qty into v_old from ss_stock where shop_id = p_shop and item_id = p_item;
  insert into ss_stock(shop_id, item_id, qty, price, source) values (p_shop, p_item, p_qty, p_price, p_source)
  on conflict (shop_id, item_id) do update set qty = p_qty, price = coalesce(p_price, ss_stock.price),
    source = p_source, updated_at = now();
  insert into ss_stock_events(shop_id, item_id, delta, source) values (p_shop, p_item, p_qty - coalesce(v_old, 0), p_source);
end $$;

-- --------------------------------------------------------------- restock -> fulfil requests -> notify
create or replace function public.ss_mark_stocked(p_shop uuid, p_item uuid, p_qty numeric, p_price numeric default null)
returns jsonb language plpgsql set search_path = public, extensions as $$
declare v_shop ss_shops; v_item ss_items; v_reqs int := 0; v_notified int := 0; n int; r record;
begin
  select * into v_shop from ss_shops where id = p_shop;
  select * into v_item from ss_items where id = p_item;
  insert into ss_stock(shop_id, item_id, qty, price, source) values (p_shop, p_item, p_qty, coalesce(p_price, v_item.mrp), 'restock')
  on conflict (shop_id, item_id) do update set qty = greatest(ss_stock.qty, 0) + p_qty,
    price = coalesce(p_price, ss_stock.price), source = 'restock', updated_at = now();
  insert into ss_stock_events(shop_id, item_id, delta, source) values (p_shop, p_item, p_qty, 'restock');

  for r in select q.id from ss_requests q
           where q.item_id = p_item and q.status = 'open' and st_dwithin(q.location, v_shop.location, 10000) loop
    update ss_requests set status = 'fulfilled', fulfilled_by = p_shop, fulfilled_at = now() where id = r.id;
    insert into ss_notifications(device_id, kind, title, body, shop_id, item_id)
    select m.device_id, 'restocked', v_item.name || ' is now available',
           v_shop.name || coalesce(', ' || v_shop.landmark, ''), p_shop, p_item
    from ss_request_members m where m.request_id = r.id;
    get diagnostics n = row_count;
    v_notified := v_notified + n;
    v_reqs := v_reqs + 1;
  end loop;
  return jsonb_build_object('requests', v_reqs, 'notified', v_notified);
end $$;

-- --------------------------------------------------------------- reservations
create or replace function public.ss_reserve(p_shop uuid, p_item uuid, p_qty numeric, p_device text, p_name text)
returns uuid language sql set search_path = public as $$
  insert into ss_reservations(shop_id, item_id, qty, device_id, customer_name)
  values (p_shop, p_item, coalesce(p_qty, 1), p_device, nullif(trim(p_name), ''))
  returning id
$$;

create or replace function public.ss_update_reservation(p_id uuid, p_status text)
returns jsonb language plpgsql set search_path = public as $$
declare v ss_reservations; v_shop ss_shops; v_item ss_items;
begin
  update ss_reservations set status = p_status, updated_at = now() where id = p_id returning * into v;
  select * into v_shop from ss_shops where id = v.shop_id;
  select * into v_item from ss_items where id = v.item_id;
  if p_status in ('accepted', 'declined') then
    insert into ss_notifications(device_id, kind, title, body, shop_id, item_id)
    values (v.device_id, 'reservation',
            case p_status when 'accepted' then v_item.name || ' is kept aside for you' else v_item.name || ': shop could not keep it' end,
            v_shop.name || case p_status when 'accepted' then ' will hold it for 2 hours' else '' end,
            v.shop_id, v.item_id);
  end if;
  return to_jsonb(v);
end $$;

-- --------------------------------------------------------------- demand for a shop
create or replace function public.ss_demand(p_shop uuid, p_radius int default 5000, p_days int default 7)
returns table(item_id uuid, name text, name_kn text, unit text, icon text, searches bigint, not_found bigint,
              asks bigint, have_qty numeric, last_at timestamptz)
language sql stable set search_path = public, extensions as $$
  with shop as (select location from ss_shops where id = p_shop),
  s as (
    select x.item_id, count(*) as searches, count(*) filter (where not x.found) as not_found, max(x.created_at) as last_at
    from ss_searches x, shop
    where x.item_id is not null and x.created_at > now() - make_interval(days => p_days)
      and st_dwithin(x.location, shop.location, p_radius)
    group by x.item_id),
  r as (
    select q.item_id, sum(q.asks) as asks, max(q.created_at) as last_at
    from ss_requests q, shop
    where q.status = 'open' and st_dwithin(q.location, shop.location, p_radius)
    group by q.item_id)
  select i.id, i.name, i.name_kn, i.unit, i.icon,
         coalesce(s.searches, 0), coalesce(s.not_found, 0), coalesce(r.asks, 0),
         coalesce(st.qty, 0), greatest(s.last_at, r.last_at)
  from (select item_id from s union select item_id from r) ids
  join ss_items i on i.id = ids.item_id
  left join s on s.item_id = ids.item_id
  left join r on r.item_id = ids.item_id
  left join ss_stock st on st.shop_id = p_shop and st.item_id = ids.item_id
  order by coalesce(s.not_found, 0) + 2 * coalesce(r.asks, 0) desc, coalesce(s.searches, 0) desc
$$;

create or replace function public.ss_demand_points(p_shop uuid, p_radius int default 5000, p_days int default 7)
returns table(lat double precision, lng double precision, item_id uuid, name text, found boolean, created_at timestamptz)
language sql stable set search_path = public, extensions as $$
  select x.lat, x.lng, x.item_id, i.name, x.found, x.created_at
  from ss_searches x join ss_items i on i.id = x.item_id, (select location from ss_shops where id = p_shop) shop
  where x.created_at > now() - make_interval(days => p_days) and st_dwithin(x.location, shop.location, p_radius)
$$;

-- --------------------------------------------------------------- AI stock check (rules on stock events)
create or replace function public.ss_stock_flags(p_shop uuid)
returns table(item_id uuid, name text, kind text, qty numeric, detail text)
language sql stable set search_path = public, extensions as $$
  with ev as (
    select e.item_id,
           sum(-e.delta) filter (where e.source = 'sale') as sold,
           count(*) filter (where e.source in ('stock_in', 'restock', 'seed', 'manual', 'voice')) as ins
    from ss_stock_events e where e.shop_id = p_shop and e.created_at > now() - interval '30 days'
    group by e.item_id),
  shop as (select location from ss_shops where id = p_shop)
  select st.item_id, i.name, 'negative', st.qty,
         'Bills sold more ' || i.name || ' than the shop has. Real count?'
  from ss_stock st join ss_items i on i.id = st.item_id
  where st.shop_id = p_shop and st.qty < 0
  union all
  select ev.item_id, i.name, 'never_stocked', st.qty,
         i.name || ' keeps selling but no stock was ever added. Did a delivery come?'
  from ev join ss_items i on i.id = ev.item_id
  join ss_stock st on st.shop_id = p_shop and st.item_id = ev.item_id
  where coalesce(ev.sold, 0) > 0 and ev.ins = 0 and st.qty >= 0
  union all
  select st.item_id, i.name, 'stale', st.qty,
         i.name || ' was last updated ' || extract(day from now() - st.updated_at)::int || ' days ago and people nearby are searching for it. Still in stock?'
  from ss_stock st join ss_items i on i.id = st.item_id, shop
  where st.shop_id = p_shop and st.qty > 0 and st.updated_at < now() - interval '14 days'
    and exists (select 1 from ss_searches x where x.item_id = st.item_id and x.created_at > now() - interval '7 days'
                and st_dwithin(x.location, shop.location, 5000))
$$;

-- --------------------------------------------------------------- shop dashboard numbers
create or replace function public.ss_shop_today(p_shop uuid) returns jsonb
language sql stable set search_path = public as $$
  select jsonb_build_object(
    'sales_total', coalesce((select sum(total) from ss_sales where shop_id = p_shop and (created_at at time zone 'Asia/Kolkata')::date = (now() at time zone 'Asia/Kolkata')::date), 0),
    'bills', (select count(*) from ss_sales where shop_id = p_shop and (created_at at time zone 'Asia/Kolkata')::date = (now() at time zone 'Asia/Kolkata')::date),
    'by_mode', coalesce((select jsonb_object_agg(payment_mode, amt) from (
        select payment_mode, sum(total) amt from ss_sales
        where shop_id = p_shop and (created_at at time zone 'Asia/Kolkata')::date = (now() at time zone 'Asia/Kolkata')::date group by payment_mode) m), '{}'::jsonb),
    'khata_outstanding', coalesce((select sum(balance) from ss_customers where shop_id = p_shop and balance > 0), 0),
    'khata_people', (select count(*) from ss_customers where shop_id = p_shop and balance > 0),
    'week', coalesce((select jsonb_agg(jsonb_build_object('day', d, 'total', coalesce(t, 0)) order by d) from (
        select gs::date d, (select sum(total) from ss_sales s where s.shop_id = p_shop and (s.created_at at time zone 'Asia/Kolkata')::date = gs::date) t
        from generate_series((now() at time zone 'Asia/Kolkata')::date - 6, (now() at time zone 'Asia/Kolkata')::date, '1 day') gs) w), '[]'::jsonb),
    'items_in_stock', (select count(*) from ss_stock where shop_id = p_shop and qty > 0)
  )
$$;

-- --------------------------------------------------------------- security
do $$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p join pg_namespace n on n.oid = p.pronamespace
           where n.nspname = 'public' and p.proname like 'ss\_%' loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $$;

alter table public.ss_shops enable row level security;
alter table public.ss_items enable row level security;
alter table public.ss_stock enable row level security;
alter table public.ss_stock_events enable row level security;
alter table public.ss_customers enable row level security;
alter table public.ss_sales enable row level security;
alter table public.ss_sale_lines enable row level security;
alter table public.ss_khata_entries enable row level security;
alter table public.ss_stock_ins enable row level security;
alter table public.ss_searches enable row level security;
alter table public.ss_requests enable row level security;
alter table public.ss_request_members enable row level security;
alter table public.ss_reservations enable row level security;
alter table public.ss_notifications enable row level security;

-- public, non-personal data can be read live by the apps (needed for realtime)
drop policy if exists ss_read on public.ss_shops;         create policy ss_read on public.ss_shops for select to anon, authenticated using (true);
drop policy if exists ss_read on public.ss_items;         create policy ss_read on public.ss_items for select to anon, authenticated using (true);
drop policy if exists ss_read on public.ss_stock;         create policy ss_read on public.ss_stock for select to anon, authenticated using (true);
drop policy if exists ss_read on public.ss_searches;      create policy ss_read on public.ss_searches for select to anon, authenticated using (true);
drop policy if exists ss_read on public.ss_requests;      create policy ss_read on public.ss_requests for select to anon, authenticated using (true);
drop policy if exists ss_read on public.ss_reservations;  create policy ss_read on public.ss_reservations for select to anon, authenticated using (true);
drop policy if exists ss_read on public.ss_notifications; create policy ss_read on public.ss_notifications for select to anon, authenticated using (true);

do $$
declare t text;
begin
  foreach t in array array['ss_stock', 'ss_searches', 'ss_requests', 'ss_reservations', 'ss_notifications', 'ss_sales'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end $$;
