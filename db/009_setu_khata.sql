-- Khata: udhaar by person (not just by name), reminders with a short pay-link code, and the numbers the screen needs.

-- short code for the pay link in the SMS (setusante.app/p/<code>)
alter table public.ss_reminders add column if not exists code text;
update public.ss_reminders set code = substr(md5(id::text || random()::text), 1, 8) where code is null;
alter table public.ss_reminders alter column code set default substr(md5(random()::text || clock_timestamp()::text), 1, 8);
create unique index if not exists ss_reminders_code on public.ss_reminders(code);
-- 'dry_run' = the SMS was written but not sent (no Vendel key yet)
alter table public.ss_reminders drop constraint if exists ss_reminders_status_check;
alter table public.ss_reminders add constraint ss_reminders_status_check check (status in ('queued', 'sent', 'failed', 'dry_run'));
alter table public.ss_reminders add column if not exists kind text not null default 'auto';  -- auto | manual

create index if not exists ss_customers_shop_phone on public.ss_customers(shop_id, phone);
create index if not exists ss_khata_entries_cust on public.ss_khata_entries(customer_id, created_at desc);

-- one udhaar / payment line. Finds the person by id, then by phone, then by name; creates them if new.
create or replace function public.ss_khata_add(p_shop uuid, p_customer uuid, p_name text, p_phone text, p_amount numeric, p_note text default null)
returns jsonb language plpgsql set search_path = public as $$
declare v_c ss_customers; v_phone text := nullif(regexp_replace(coalesce(p_phone, ''), '\D', '', 'g'), '');
begin
  if v_phone is not null then
    v_phone := right(v_phone, 10);
    if length(v_phone) <> 10 then raise exception 'Phone number must have 10 digits'; end if;
  end if;
  if p_customer is not null then
    select * into v_c from ss_customers where id = p_customer and shop_id = p_shop;
    if not found then raise exception 'customer not found'; end if;
  end if;
  if v_c.id is null and v_phone is not null then
    select * into v_c from ss_customers where shop_id = p_shop and phone = v_phone limit 1;
  end if;
  if v_c.id is null and coalesce(trim(p_name), '') <> '' then
    select * into v_c from ss_customers where shop_id = p_shop and lower(name) = lower(trim(p_name))
      and (v_phone is null or phone is null or phone = v_phone) order by created_at limit 1;
  end if;
  if v_c.id is null then
    if coalesce(trim(p_name), '') = '' then raise exception 'customer name needed'; end if;
    insert into ss_customers(shop_id, name, phone) values (p_shop, initcap(trim(p_name)), v_phone) returning * into v_c;
  elsif v_phone is not null and v_c.phone is null then
    update ss_customers set phone = v_phone where id = v_c.id returning * into v_c;
  end if;
  if coalesce(p_amount, 0) <> 0 then
    update ss_customers set balance = balance + p_amount where id = v_c.id returning * into v_c;
    insert into ss_khata_entries(shop_id, customer_id, amount, note)
    values (p_shop, v_c.id, p_amount, coalesce(p_note, case when p_amount < 0 then 'Paid' else 'Udhaar' end));
  end if;
  return to_jsonb(v_c);
end $$;

-- people with their last activity, for the khata screen
create or replace function public.ss_khata_people(p_shop uuid)
returns table(id uuid, name text, phone text, balance numeric, reminders boolean, last_reminded_at timestamptz,
              last_entry_at timestamptz, since timestamptz, entries bigint)
language sql stable set search_path = public as $$
  select c.id, c.name, c.phone, c.balance, c.reminders, c.last_reminded_at,
         max(e.created_at), c.created_at, count(e.id)
  from ss_customers c left join ss_khata_entries e on e.customer_id = c.id
  where c.shop_id = p_shop
  group by c.id
  order by (c.balance > 0) desc, c.balance desc, max(e.created_at) desc nulls last
$$;

-- totals for the top of the screen
create or replace function public.ss_khata_summary(p_shop uuid)
returns jsonb language sql stable set search_path = public as $$
  select jsonb_build_object(
    'outstanding', coalesce((select sum(balance) from ss_customers where shop_id = p_shop and balance > 0), 0),
    'people', (select count(*) from ss_customers where shop_id = p_shop and balance > 0),
    'no_phone', (select count(*) from ss_customers where shop_id = p_shop and balance > 0 and phone is null),
    'collected_7d', coalesce((select -sum(amount) from ss_khata_entries where shop_id = p_shop and amount < 0 and created_at > now() - interval '7 days'), 0),
    'given_7d', coalesce((select sum(amount) from ss_khata_entries where shop_id = p_shop and amount > 0 and created_at > now() - interval '7 days'), 0),
    'reminded_7d', (select count(*) from ss_reminders where shop_id = p_shop and status in ('sent', 'dry_run') and created_at > now() - interval '7 days'),
    'reminder_days', (select reminder_days from ss_shops where id = p_shop));
$$;

-- the server calls as anon + x-ss-key; these are not security definer, so RLS on ss_customers / ss_khata_entries
-- (ss_is_server) still blocks anyone without the server key.
grant execute on function public.ss_khata_add(uuid, uuid, text, text, numeric, text) to anon, authenticated, service_role;
grant execute on function public.ss_khata_people(uuid) to anon, authenticated, service_role;
grant execute on function public.ss_khata_summary(uuid) to anon, authenticated, service_role;
