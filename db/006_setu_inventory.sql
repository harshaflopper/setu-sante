-- Phase A: inventory foundation (photo + voice stocking, cost/MRP/expiry, confidence,
-- customer phone identity, price privacy, udhaar reminders).

-- ------------------------------------------------------------------ items: shop-created items
alter table public.ss_items add column if not exists created_by_shop uuid references public.ss_shops(id) on delete set null;
alter table public.ss_items add column if not exists photo_url text;
alter table public.ss_items add column if not exists brand text;
alter table public.ss_items add column if not exists size text;
alter table public.ss_items add column if not exists verified boolean not null default true;

-- ------------------------------------------------------------------ stock: money, levels, confirmation
alter table public.ss_stock add column if not exists cost_price numeric(10,2);
alter table public.ss_stock add column if not exists mrp numeric(10,2);
alter table public.ss_stock add column if not exists low_level numeric(12,3);
alter table public.ss_stock add column if not exists confirmed_at timestamptz;
alter table public.ss_stock add column if not exists photo_url text;
update public.ss_stock set confirmed_at = updated_at where confirmed_at is null;

alter table public.ss_stock_ins add column if not exists total_cost numeric(12,2);
alter table public.ss_stock_ins add column if not exists source text not null default 'bill';

-- batches carry expiry; stock qty stays the single truth for "how many"
create table if not exists public.ss_batches (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.ss_shops(id) on delete cascade,
  item_id uuid not null references public.ss_items(id) on delete cascade,
  qty numeric(12,3) not null,
  expiry date,
  cost_price numeric(10,2),
  mrp numeric(10,2),
  stock_in_id uuid references public.ss_stock_ins(id) on delete set null,
  created_at timestamptz not null default now()
);
create index if not exists ss_batches_shop_expiry on public.ss_batches(shop_id, expiry);

-- customers tell us "it was not there" / "it was there": feeds confidence
create table if not exists public.ss_stock_reports (
  id bigserial primary key,
  shop_id uuid not null references public.ss_shops(id) on delete cascade,
  item_id uuid not null references public.ss_items(id) on delete cascade,
  device_id text,
  kind text not null check (kind in ('not_there', 'was_there')),
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------------------ shops: privacy + reminders + onboarding
alter table public.ss_shops add column if not exists show_prices boolean not null default false;
alter table public.ss_shops add column if not exists reminder_days integer not null default 7;
alter table public.ss_shops add column if not exists owner_device text;
alter table public.ss_shops add column if not exists created_via text not null default 'seed';
update public.ss_shops set show_prices = true where created_via = 'seed';

-- ------------------------------------------------------------------ customers: phone is the identity
alter table public.ss_customers drop constraint if exists ss_customers_shop_id_name_key;
alter table public.ss_customers add column if not exists reminders boolean not null default true;
alter table public.ss_customers add column if not exists last_reminded_at timestamptz;
create unique index if not exists ss_customers_shop_phone on public.ss_customers(shop_id, phone) where phone is not null;

create table if not exists public.ss_reminders (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.ss_shops(id) on delete cascade,
  customer_id uuid not null references public.ss_customers(id) on delete cascade,
  amount numeric(12,2) not null,
  channel text not null default 'sms',
  body text,
  status text not null default 'queued' check (status in ('queued', 'sent', 'failed')),
  provider_ref text,
  error text,
  created_at timestamptz not null default now(),
  sent_at timestamptz
);

-- ------------------------------------------------------------------ sales: discount + new sources
alter table public.ss_sales add column if not exists discount numeric(12,2) not null default 0;
alter table public.ss_sales drop constraint if exists ss_sales_source_check;
alter table public.ss_sales add constraint ss_sales_source_check
  check (source in ('chit', 'voice', 'manual', 'photo', 'quick'));

-- ------------------------------------------------------------------ RLS for new tables (server only)
alter table public.ss_batches enable row level security;
alter table public.ss_stock_reports enable row level security;
alter table public.ss_reminders enable row level security;
drop policy if exists ss_server on public.ss_batches;
create policy ss_server on public.ss_batches for all using (public.ss_is_server()) with check (public.ss_is_server());
drop policy if exists ss_server on public.ss_stock_reports;
create policy ss_server on public.ss_stock_reports for all using (public.ss_is_server()) with check (public.ss_is_server());
drop policy if exists ss_server on public.ss_reminders;
create policy ss_server on public.ss_reminders for all using (public.ss_is_server()) with check (public.ss_is_server());

-- ------------------------------------------------------------------ helpers
create or replace function public.ss_norm_phone(p text) returns text
language sql immutable as $$
  select case when length(regexp_replace(coalesce(p, ''), '\D', '', 'g')) >= 10
              then right(regexp_replace(p, '\D', '', 'g'), 10) end
$$;

-- find or create a customer. Phone wins; a bare name that matches 2+ people is refused
-- so the app can ask "which Ravi?".
create or replace function public.ss_resolve_customer(p_shop uuid, p_name text, p_phone text)
returns uuid language plpgsql set search_path = public as $$
declare v_phone text := ss_norm_phone(p_phone); v_id uuid; v_n int;
begin
  if v_phone is not null then
    select id into v_id from ss_customers where shop_id = p_shop and phone = v_phone;
    if found then
      if coalesce(trim(p_name), '') <> '' then
        update ss_customers set name = initcap(trim(p_name)) where id = v_id and name ~ '^\d';
      end if;
      return v_id;
    end if;
    insert into ss_customers(shop_id, name, phone)
    values (p_shop, coalesce(nullif(initcap(trim(p_name)), ''), v_phone), v_phone) returning id into v_id;
    return v_id;
  end if;
  if coalesce(trim(p_name), '') = '' then raise exception 'customer name or phone needed'; end if;
  select count(*) into v_n from ss_customers where shop_id = p_shop and lower(name) = lower(trim(p_name));
  if v_n > 1 then
    raise exception 'AMBIGUOUS_CUSTOMER' using detail = (
      select jsonb_agg(jsonb_build_object('id', id, 'name', name, 'phone4', right(phone, 4)))::text
      from ss_customers where shop_id = p_shop and lower(name) = lower(trim(p_name)));
  end if;
  select id into v_id from ss_customers where shop_id = p_shop and lower(name) = lower(trim(p_name));
  if found then return v_id; end if;
  insert into ss_customers(shop_id, name) values (p_shop, initcap(trim(p_name))) returning id into v_id;
  return v_id;
end $$;

-- khata entry by name and/or phone (+ credit, - payment)
create or replace function public.ss_khata_add(p_shop uuid, p_name text, p_phone text, p_amount numeric, p_note text default null)
returns jsonb language plpgsql set search_path = public as $$
declare v_id uuid; v_c ss_customers;
begin
  v_id := ss_resolve_customer(p_shop, p_name, p_phone);
  update ss_customers set balance = balance + p_amount where id = v_id returning * into v_c;
  insert into ss_khata_entries(shop_id, customer_id, amount, note)
  values (p_shop, v_id, p_amount, coalesce(p_note, case when p_amount < 0 then 'Paid' else 'Udhaar' end));
  return to_jsonb(v_c);
end $$;

-- ------------------------------------------------------------------ add stock (photo / voice / bill)
-- p = {shop_id, source, supplier, invoice_url, lines:[{item_id | new_item:{name,name_kn,category,unit,brand,size,
--       aliases,photo_url,gst_rate,hsn}, qty, unit, mode:'add'|'set', price, cost_price, mrp, expiry, low_level, photo_url}]}
create or replace function public.ss_add_stock(p jsonb) returns jsonb
language plpgsql set search_path = public, extensions as $$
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
      insert into ss_items(slug, name, name_kn, aliases, category, unit, brand, size, photo_url, gst_rate, hsn,
                           created_by_shop, verified, icon)
      values (v_slug, v_new->>'name', v_new->>'name_kn',
              coalesce(array(select jsonb_array_elements_text(v_new->'aliases')), '{}'),
              coalesce(nullif(v_new->>'category', ''), 'general'), coalesce(nullif(v_new->>'unit', ''), 'pc'),
              v_new->>'brand', v_new->>'size', coalesce(v_new->>'photo_url', v_line->>'photo_url'),
              coalesce((v_new->>'gst_rate')::numeric, 0), v_new->>'hsn', v_shop, false, v_new->>'icon')
      returning * into v_item;
    end if;
    if v_item.id is null then continue; end if;

    v_mode := coalesce(nullif(v_line->>'mode', ''), 'add');
    v_qty := ss_convert(coalesce((v_line->>'qty')::numeric, 0), coalesce(nullif(v_line->>'unit', ''), v_item.unit), v_item.unit);
    select qty into v_old from ss_stock where shop_id = v_shop and item_id = v_item.id;
    v_new_qty := case when v_mode = 'set' then v_qty else greatest(coalesce(v_old, 0), 0) + v_qty end;

    insert into ss_stock(shop_id, item_id, qty, price, cost_price, mrp, low_level, photo_url, source, confirmed_at)
    values (v_shop, v_item.id, v_new_qty,
            coalesce((v_line->>'price')::numeric, (v_line->>'mrp')::numeric, v_item.mrp),
            (v_line->>'cost_price')::numeric, coalesce((v_line->>'mrp')::numeric, v_item.mrp),
            (v_line->>'low_level')::numeric, v_line->>'photo_url', v_src, now())
    on conflict (shop_id, item_id) do update set
      qty = v_new_qty,
      price = coalesce((v_line->>'price')::numeric, ss_stock.price, (v_line->>'mrp')::numeric),
      cost_price = coalesce((v_line->>'cost_price')::numeric, ss_stock.cost_price),
      mrp = coalesce((v_line->>'mrp')::numeric, ss_stock.mrp),
      low_level = coalesce((v_line->>'low_level')::numeric, ss_stock.low_level),
      photo_url = coalesce(v_line->>'photo_url', ss_stock.photo_url),
      source = v_src, updated_at = now(), confirmed_at = now();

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

-- shopkeeper says "yes, still there" (or a new count) -> confidence back to full
create or replace function public.ss_confirm_stock(p_shop uuid, p_item uuid, p_qty numeric default null)
returns void language plpgsql set search_path = public as $$
declare v_old numeric;
begin
  select qty into v_old from ss_stock where shop_id = p_shop and item_id = p_item;
  update ss_stock set confirmed_at = now(), updated_at = now(), qty = coalesce(p_qty, qty)
   where shop_id = p_shop and item_id = p_item;
  if p_qty is not null then
    insert into ss_stock_events(shop_id, item_id, delta, source) values (p_shop, p_item, p_qty - coalesce(v_old, 0), 'manual');
  end if;
end $$;

-- confidence 0..1 that the shop really has the item now:
-- fresh confirmation counts most, sales after confirmation lower it a little,
-- recent "not there" reports from customers lower it a lot.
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
      - case when st.low_level is not null and st.qty <= st.low_level then 0.15 else 0 end))
  end
  from ss_stock st where st.shop_id = p_shop and st.item_id = p_item
$$;

-- items with a batch expiring within p_days while the shop still holds stock
create or replace function public.ss_expiring(p_shop uuid, p_days int default 30)
returns table(item_id uuid, name text, name_kn text, expiry date, days_left int, qty numeric)
language sql stable set search_path = public as $$
  select b.item_id, i.name, i.name_kn, min(b.expiry), (min(b.expiry) - current_date)::int, st.qty
  from ss_batches b join ss_items i on i.id = b.item_id
  join ss_stock st on st.shop_id = b.shop_id and st.item_id = b.item_id
  where b.shop_id = p_shop and b.expiry is not null and b.expiry <= current_date + p_days and st.qty > 0
  group by b.item_id, i.name, i.name_kn, st.qty
  order by min(b.expiry)
$$;

-- udhaar customers due for a reminder
create or replace function public.ss_reminders_due(p_shop uuid)
returns table(customer_id uuid, name text, phone text, balance numeric, last_reminded_at timestamptz)
language sql stable set search_path = public as $$
  select c.id, c.name, c.phone, c.balance, c.last_reminded_at
  from ss_customers c join ss_shops s on s.id = c.shop_id
  where c.shop_id = p_shop and c.balance > 0 and c.reminders and c.phone is not null
    and (c.last_reminded_at is null or c.last_reminded_at < now() - make_interval(days => s.reminder_days))
  order by c.balance desc
$$;

-- ------------------------------------------------------------------ sale: discount + customer by phone
create or replace function public.ss_commit_sale(p jsonb) returns jsonb
language plpgsql set search_path = public, extensions as $$
declare
  v_shop ss_shops; v_sale uuid; v_no int; v_mode text; v_doc text; v_line jsonb; v_item ss_items;
  v_qty numeric; v_rate numeric; v_amount numeric; v_gst numeric; v_taxable numeric; v_tax numeric;
  t_total numeric := 0; t_taxable numeric := 0; t_tax numeric := 0; v_cust uuid; v_conv numeric;
  v_unit text; v_item_id uuid; v_cgst numeric; v_disc numeric; v_f numeric;
begin
  select * into v_shop from ss_shops where id = (p->>'shop_id')::uuid;
  if not found then raise exception 'shop not found'; end if;
  v_mode := coalesce(nullif(p->>'payment_mode', ''), 'cash');
  v_doc := case v_shop.gst_mode when 'regular' then 'tax_invoice' when 'composition' then 'bill_of_supply' else 'bill' end;
  select coalesce(max(bill_no), 0) + 1 into v_no from ss_sales where shop_id = v_shop.id;
  v_disc := greatest(coalesce((p->>'discount')::numeric, 0), 0);

  if v_mode = 'khata' or coalesce(p->>'customer_phone', '') <> '' or coalesce(p->>'customer_id', '') <> '' then
    if v_mode = 'khata' and coalesce(trim(p->>'customer_name'), '') = '' and coalesce(p->>'customer_phone', '') = ''
       and coalesce(p->>'customer_id', '') = '' then
      raise exception 'khata needs a customer name or phone';
    end if;
    if coalesce(p->>'customer_id', '') <> '' then
      v_cust := (p->>'customer_id')::uuid;
    else
      v_cust := ss_resolve_customer(v_shop.id, p->>'customer_name', p->>'customer_phone');
    end if;
  end if;

  insert into ss_sales(shop_id, bill_no, customer_id, customer_name, payment_mode, source, chit_url, doc_type)
  values (v_shop.id, v_no, v_cust,
          coalesce((select name from ss_customers where id = v_cust), nullif(trim(p->>'customer_name'), '')),
          v_mode, coalesce(nullif(p->>'source', ''), 'manual'), p->>'chit_url', v_doc)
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

  -- discount reduces the taxable value and the tax in proportion
  v_disc := least(v_disc, t_total);
  if v_disc > 0 and t_total > 0 then
    v_f := (t_total - v_disc) / t_total;
    t_taxable := round(t_taxable * v_f, 2);
    t_tax := round(t_tax * v_f, 2);
    t_total := t_total - v_disc;
  end if;
  v_cgst := round(t_tax / 2, 2);
  update ss_sales set taxable = t_taxable, cgst = v_cgst, sgst = t_tax - v_cgst, total = t_total, discount = v_disc
   where id = v_sale;

  if v_mode = 'khata' then
    update ss_customers set balance = balance + t_total where id = v_cust;
    insert into ss_khata_entries(shop_id, customer_id, amount, note, sale_id)
    values (v_shop.id, v_cust, t_total, 'Bill #' || v_no, v_sale);
  end if;

  return (select jsonb_build_object(
    'id', s.id, 'bill_no', s.bill_no, 'doc_type', s.doc_type, 'payment_mode', s.payment_mode,
    'customer_name', s.customer_name, 'customer_id', s.customer_id,
    'customer_phone', (select phone from ss_customers where id = s.customer_id),
    'taxable', s.taxable, 'cgst', s.cgst, 'sgst', s.sgst, 'discount', s.discount, 'total', s.total,
    'created_at', s.created_at,
    'shop', jsonb_build_object('name', v_shop.name, 'upi_id', v_shop.upi_id, 'gstin', v_shop.gstin,
                               'gst_mode', v_shop.gst_mode, 'landmark', v_shop.landmark, 'village', v_shop.village),
    'lines', (select coalesce(jsonb_agg(jsonb_build_object('name', l.name, 'qty', l.qty, 'unit', l.unit, 'rate', l.rate,
              'amount', l.amount, 'gst_rate', l.gst_rate, 'taxable', l.taxable, 'tax', l.tax)), '[]'::jsonb)
              from ss_sale_lines l where l.sale_id = s.id))
    from ss_sales s where s.id = v_sale);
end $$;

-- ------------------------------------------------------------------ grants (RLS guards the writes)
do $$
declare f text;
begin
  foreach f in array array[
    'ss_norm_phone(text)', 'ss_resolve_customer(uuid,text,text)', 'ss_khata_add(uuid,text,text,numeric,text)',
    'ss_add_stock(jsonb)', 'ss_confirm_stock(uuid,uuid,numeric)', 'ss_confidence(uuid,uuid)',
    'ss_expiring(uuid,int)', 'ss_reminders_due(uuid)', 'ss_commit_sale(jsonb)']
  loop
    execute format('revoke all on function public.%s from public', f);
    execute format('grant execute on function public.%s to anon, authenticated, service_role', f);
  end loop;
end $$;
