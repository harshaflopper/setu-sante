-- Khata entry by customer name. p_amount > 0 = credit given (udhaar), < 0 = payment received.
create or replace function public.ss_khata_entry(p_shop uuid, p_name text, p_amount numeric, p_note text default null)
returns jsonb language plpgsql set search_path = public as $$
declare v_c ss_customers;
begin
  if coalesce(trim(p_name), '') = '' then raise exception 'customer name needed'; end if;
  select * into v_c from ss_customers where shop_id = p_shop and lower(name) = lower(trim(p_name)) limit 1;
  if not found then
    insert into ss_customers(shop_id, name) values (p_shop, initcap(trim(p_name))) returning * into v_c;
  end if;
  update ss_customers set balance = balance + p_amount where id = v_c.id returning * into v_c;
  insert into ss_khata_entries(shop_id, customer_id, amount, note)
  values (p_shop, v_c.id, p_amount, coalesce(p_note, case when p_amount < 0 then 'Paid' else 'Udhaar' end));
  return to_jsonb(v_c);
end $$;
revoke all on function public.ss_khata_entry(uuid, text, numeric, text) from public;
grant execute on function public.ss_khata_entry(uuid, text, numeric, text) to anon, authenticated, service_role;
