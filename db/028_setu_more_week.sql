-- A full week of shop life for More Supermarket (SIT Back Gate), so its Daily Shop Paper shows a complete analysis:
-- bills with lines (descriptive: what sold), stock moves, udhaar customers, expiring batches, and searches by people
-- nearby (predictive: what they want that this shop does not keep). Search rows carry device_id 'sit-…'.
do $$
declare
  v_shop uuid := '413fad75-69de-4bde-99a0-ca65028e7201';
  items uuid[] := array['1bb7ee9f-108b-4554-889e-d4b84d77d6d6','8d66900c-9c3c-42fd-94fa-ea83709a7cec','ad9c8c05-778c-48d7-9d29-b7bfa8bc297b',
    '1c6347a0-447b-4f7f-9c07-aa9271d2a182','503c4295-b74a-4462-b922-3d1d90d07786','27cbc9db-0a2a-4dd6-8a9f-49b97e1c1d12',
    '4fb27adc-91eb-417d-b3b4-256e033af347','1be6cb56-9d59-495e-a21d-7330e2c6dca2','d0bd3b8c-3ba9-40db-8a76-680080d4fc06',
    '46034a6b-fa56-412c-8f62-38d466ad3f49']::uuid[];
  weights int[] := array[22,20,14,9,8,6,6,5,4,1];
  maxq int[] := array[4,5,2,2,3,1,1,2,1,1];
  khata_people uuid[];
  v_bill int := 0; d int; b int; l int; nb int; nl int; r int; acc int; k int; q int; pick int; j int;
  v_sale uuid; v_at timestamptz; v_total numeric; v_item uuid; v_price numeric; v_name text; v_unit text; v_mode text; v_cust uuid;
begin
  perform setseed(0.42);
  if exists (select 1 from ss_sales where shop_id = v_shop) then raise notice 'already filled'; return; end if;

  -- udhaar customers (two Gurus told apart by a nickname)
  insert into ss_customers (shop_id, name, balance, note, promise_on, created_at) values
    (v_shop, 'Ravi', 0, 'bus stand', current_date, now() - interval '40 days'),
    (v_shop, 'Guru', 0, 'bus stand', null, now() - interval '30 days'),
    (v_shop, 'Guru', 0, 'school teacher', current_date + 2, now() - interval '25 days'),
    (v_shop, 'Lakshmamma', 0, null, null, now() - interval '60 days'),
    (v_shop, 'Manjunath', 0, 'auto driver', null, now() - interval '20 days');
  select array_agg(id order by created_at) into khata_people from ss_customers where shop_id = v_shop;

  for d in reverse 6..0 loop
    nb := 18 + floor(random() * 11)::int;
    for b in 1..nb loop
      v_bill := v_bill + 1;
      v_at := date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'
              - make_interval(days => d) + make_interval(mins => 7 * 60 + floor(random() * 14 * 60)::int);
      if v_at > now() then v_at := now() - make_interval(mins => floor(random() * 300)::int); end if;
      r := floor(random() * 100)::int;
      v_mode := case when r < 55 then 'cash' when r < 88 then 'upi' else 'khata' end;
      v_cust := case when v_mode = 'khata' then khata_people[1 + floor(random() * array_length(khata_people, 1))::int] end;
      v_sale := gen_random_uuid(); v_total := 0;
      insert into ss_sales (id, shop_id, bill_no, customer_id, customer_name, payment_mode, source, total, created_at)
        values (v_sale, v_shop, v_bill, v_cust, (select name from ss_customers where id = v_cust), v_mode, (array['manual','manual','manual','voice','chit'])[1 + floor(random() * 5)::int], 0, v_at);
      nl := 1 + floor(random() * 3.4)::int;
      for l in 1..nl loop
        r := floor(random() * 95)::int; acc := 0; pick := 10;
        for j in 1..10 loop acc := acc + weights[j]; if r < acc then pick := j; exit; end if; end loop;
        v_item := items[pick]; q := 1 + floor(random() * maxq[pick])::int;
        select st.price, i.name, i.unit into v_price, v_name, v_unit from ss_stock st join ss_items i on i.id = st.item_id where st.shop_id = v_shop and st.item_id = v_item;
        insert into ss_sale_lines (sale_id, item_id, name, qty, unit, rate, amount) values (v_sale, v_item, v_name, q, v_unit, v_price, q * v_price);
        insert into ss_stock_events (shop_id, item_id, delta, source, ref_id, created_at) values (v_shop, v_item, -q, 'sale', v_sale, v_at);
        v_total := v_total + q * v_price;
      end loop;
      update ss_sales set total = v_total where id = v_sale;
      if v_mode = 'khata' then
        insert into ss_khata_entries (shop_id, customer_id, amount, note, sale_id, created_at) values (v_shop, v_cust, v_total, 'bill ' || v_bill, v_sale, v_at);
      end if;
    end loop;
  end loop;
  -- a few payments back
  insert into ss_khata_entries (shop_id, customer_id, amount, note, created_at) values
    (v_shop, khata_people[4], -200, 'paid', now() - interval '3 days'),
    (v_shop, khata_people[5], -150, 'paid', now() - interval '1 day');
  update ss_customers c set balance = coalesce((select sum(amount) from ss_khata_entries e where e.customer_id = c.id), 0) where c.shop_id = v_shop;

  -- what is left on the shelf after the week: salt and Maggi close to finishing, Good Day hardly moving
  update ss_stock set qty = 14, updated_at = now() - interval '2 days' where shop_id = v_shop and item_id = 'ad9c8c05-778c-48d7-9d29-b7bfa8bc297b';
  update ss_stock set qty = 24, updated_at = now() - interval '2 days' where shop_id = v_shop and item_id = '1bb7ee9f-108b-4554-889e-d4b84d77d6d6';
  update ss_stock set updated_at = now() - interval '18 days' where shop_id = v_shop and item_id = '46034a6b-fa56-412c-8f62-38d466ad3f49';
  insert into ss_batches (shop_id, item_id, qty, expiry, created_at) values
    (v_shop, '46034a6b-fa56-412c-8f62-38d466ad3f49', 60, current_date + 9, now() - interval '18 days'),
    (v_shop, '8d66900c-9c3c-42fd-94fa-ea83709a7cec', 40, current_date + 16, now() - interval '10 days');
end $$;

-- searches by people around the shop in the last 7 days
do $$
declare
  c_lat float8 := 13.32877; c_lng float8 := 77.12251;
  -- item, how many searches this week, found in some shop?
  plan jsonb := '[
    ["ba5f5c58-6cb6-450b-8b29-0c8efd50b56b",16,false], ["5c45a2cf-5935-43eb-b4de-aae80d3a9292",12,false],
    ["f39eaa84-2980-4d6c-bba6-1e88941d4170",10,false], ["8c58f530-1386-43d5-be23-b0b009ca05d3",9,true],
    ["4d94ad65-7242-499d-9719-9906327a90ca",8,false], ["bd5bfc2a-5a21-4ecd-88e9-931e7f18c036",7,false],
    ["2652381a-4c2c-42fc-8ed2-c07b6b577ecf",6,true],  ["fa08c72d-2ed0-4678-a9fc-d334644636b8",5,false],
    ["27ee1d59-2f40-4ef9-bbda-815ec1092f09",4,false], ["8d004cd8-b4a4-4ab4-a493-7dca6e2ec882",3,false],
    ["ad9c8c05-778c-48d7-9d29-b7bfa8bc297b",11,true], ["1bb7ee9f-108b-4554-889e-d4b84d77d6d6",9,true],
    ["8d66900c-9c3c-42fd-94fa-ea83709a7cec",6,true],  ["4fb27adc-91eb-417d-b3b4-256e033af347",4,true]]';
  e jsonb; i int; v_lat float8; v_lng float8; v_at timestamptz; v_q text;
begin
  perform setseed(0.7);
  if exists (select 1 from ss_searches where device_id like 'sit-%') then return; end if;
  for e in select * from jsonb_array_elements(plan) loop
    select coalesce(name_kn, name) into v_q from ss_items where id = (e->>0)::uuid;
    for i in 1..(e->>1)::int loop
      v_lat := c_lat + (random() - 0.5) * 0.016; v_lng := c_lng + (random() - 0.5) * 0.016;
      v_at := now() - make_interval(days => floor(random() * 7)::int, mins => floor(random() * 600)::int);
      insert into ss_searches (device_id, query, item_id, lat, lng, location, found, shops_found, created_at)
        values ('sit-' || floor(random() * 60)::int, v_q, (e->>0)::uuid, v_lat, v_lng,
                extensions.st_setsrid(extensions.st_makepoint(v_lng, v_lat), 4326)::extensions.geography,
                (e->>2)::boolean, case when (e->>2)::boolean then 1 else 0 end, v_at);
    end loop;
  end loop;
end $$;

-- show these searches too (the "demand starts clean" rule hid rows before 2026-12-12)
drop policy if exists ss_real on public.ss_searches;
create policy ss_real on public.ss_searches as restrictive for select to anon, authenticated
  using ((created_at >= '2026-12-12' or device_id like 'sit-%') and (device_id is null or device_id not like 'seed%'));
