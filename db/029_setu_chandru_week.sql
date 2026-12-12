-- A full week of shop life for New Chandru Metal Stores (utensils, Tumakuru), so its Daily Shop Paper is complete:
-- bills, stock moves, udhaar customers and searches by people nearby, including utensils it does not keep yet.
insert into ss_items (slug, name, name_kn, aliases, category, unit, icon, verified)
select * from (values
  ('steel-tiffin-3', 'Steel Tiffin Box (3 tier)', 'ಸ್ಟೀಲ್ ಟಿಫಿನ್ ಬಾಕ್ಸ್ (3 ಡಬ್ಬಿ)', array['tiffin','lunch box','ಟಿಫಿನ್'], 'utensils', 'pc', 'art:tiffin', true),
  ('pressure-cooker-3l', 'Pressure Cooker 3 L', 'ಪ್ರೆಷರ್ ಕುಕ್ಕರ್ 3 ಲೀ', array['cooker 3 litre','ಕುಕ್ಕರ್'], 'utensils', 'pc', 'art:cooker', true),
  ('brass-deepa', 'Brass Deepa (oil lamp)', 'ಹಿತ್ತಾಳೆ ದೀಪ', array['deepa','diya','ದೀಪ','lamp'], 'utensils', 'pc', 'art:lamp', true),
  ('steel-thali', 'Steel Thali Plate', 'ಸ್ಟೀಲ್ ತಟ್ಟೆ', array['plate','thali','ತಟ್ಟೆ'], 'utensils', 'pc', 'art:plate', true),
  ('iron-kadai', 'Iron Kadai', 'ಕಬ್ಬಿಣದ ಬಾಣಲೆ', array['kadai','ಬಾಣಲೆ'], 'utensils', 'pc', 'art:kadai', true)
) v(slug, name, name_kn, aliases, category, unit, icon, verified)
where not exists (select 1 from ss_items i where i.slug = v.slug);

do $$
declare
  v_shop uuid := 'e9eaac73-fd22-4078-8b4b-dce44dc0360d';
  items uuid[] := array['81598247-3d42-455c-8ae9-ba531aa5578c','0b78b164-1485-4602-ac8a-57795870103a','4e3a5630-bcb4-4459-a890-8328fb7337d5',
    'ca8c3729-596c-4d99-89b9-5ffbf7f6297f','8fcba8ed-66e0-4ebc-b9b7-5eacde817d8d','efe3f522-250c-4f74-92db-be41fdfb56ed',
    '424222eb-c7f1-4b8f-8f83-d822065f8325','c9b98090-2fc8-4ec3-b855-2bfbbe81b356','0aeb776f-41b3-4939-a49e-3700c4aaea00',
    '320ca16a-2106-4370-b084-9e1569087cd9','635e47d0-f94b-40ee-b16b-77f2a59b71e6','48fa32f1-f627-40bd-a0a8-b0d57ef14d2d',
    '9ca8d010-ba89-4ee8-b9cb-623a68584b19','613ffad9-0468-4eb3-8f59-cdfb5bf2e81a','cc7d1240-ea0a-4c69-8d74-208b4c00eba1',
    'f3fec8f6-4a14-404b-aff3-ebaf5e5200c2','0dddd5d9-eab7-432e-8b29-41df06e1c2bd','3e4a8e78-063b-483e-b55f-c06125f543ad',
    '9a173565-7301-4bb5-905d-b14c9c65d672','c3746cae-e0cc-492c-9742-3041e90ef443','b457c700-fc2a-4f07-a98e-6e181e86e55a']::uuid[];
  weights int[] := array[14,12,8,7,7,6,6,6,5,4,4,5,4,3,3,2,2,1,1,1,4];
  maxq int[] := array[2,6,2,2,2,1,2,1,1,1,1,1,1,1,1,1,1,1,1,1,3];
  wsum int; khata_people uuid[];
  v_bill int := 0; d int; b int; l int; nb int; nl int; r int; acc int; pick int; j int; q int;
  v_sale uuid; v_at timestamptz; v_total numeric; v_price numeric; v_name text; v_unit text; v_mode text; v_cust uuid;
begin
  perform setseed(0.23);
  if exists (select 1 from ss_customers where shop_id = v_shop and note = 'ಮದುವೆ ಆರ್ಡರ್') then return; end if;
  select coalesce(max(bill_no), 0) into v_bill from ss_sales where shop_id = v_shop;
  select sum(x) into wsum from unnest(weights) x;

  insert into ss_customers (shop_id, name, balance, note, promise_on, created_at) values
    (v_shop, 'ಶಿವಣ್ಣ', 0, 'ಮದುವೆ ಆರ್ಡರ್', current_date, now() - interval '35 days'),
    (v_shop, 'ಗೌರಮ್ಮ', 0, null, null, now() - interval '50 days'),
    (v_shop, 'ನಾಗರಾಜ್', 0, 'ಹೋಟೆಲ್', current_date + 3, now() - interval '22 days'),
    (v_shop, 'ನಾಗರಾಜ್', 0, 'ದೇವಸ್ಥಾನ ಬೀದಿ', null, now() - interval '15 days');
  select array_agg(id order by created_at) into khata_people from ss_customers where shop_id = v_shop and created_at > now() - interval '60 days';

  for d in reverse 6..0 loop
    nb := 6 + floor(random() * 6)::int;
    for b in 1..nb loop
      v_bill := v_bill + 1;
      v_at := date_trunc('day', now() at time zone 'Asia/Kolkata') at time zone 'Asia/Kolkata'
              - make_interval(days => d) + make_interval(mins => 9 * 60 + floor(random() * 11 * 60)::int);
      if v_at > now() then v_at := now() - make_interval(mins => floor(random() * 300)::int); end if;
      r := floor(random() * 100)::int;
      v_mode := case when r < 50 then 'cash' when r < 85 then 'upi' else 'khata' end;
      v_cust := case when v_mode = 'khata' then khata_people[1 + floor(random() * array_length(khata_people, 1))::int] end;
      v_sale := gen_random_uuid(); v_total := 0;
      insert into ss_sales (id, shop_id, bill_no, customer_id, customer_name, payment_mode, source, total, created_at)
        values (v_sale, v_shop, v_bill, v_cust, (select name from ss_customers where id = v_cust), v_mode, (array['manual','manual','voice','chit'])[1 + floor(random() * 4)::int], 0, v_at);
      nl := 1 + floor(random() * 2.6)::int;
      for l in 1..nl loop
        r := floor(random() * wsum)::int; acc := 0; pick := 1;
        for j in 1..array_length(items, 1) loop acc := acc + weights[j]; if r < acc then pick := j; exit; end if; end loop;
        q := 1 + floor(random() * maxq[pick])::int;
        select st.price, i.name, i.unit into v_price, v_name, v_unit from ss_stock st join ss_items i on i.id = st.item_id where st.shop_id = v_shop and st.item_id = items[pick];
        insert into ss_sale_lines (sale_id, item_id, name, qty, unit, rate, amount) values (v_sale, items[pick], v_name, q, v_unit, v_price, q * v_price);
        insert into ss_stock_events (shop_id, item_id, delta, source, ref_id, created_at) values (v_shop, items[pick], -q, 'sale', v_sale, v_at);
        v_total := v_total + q * v_price;
      end loop;
      update ss_sales set total = v_total where id = v_sale;
      if v_mode = 'khata' then
        insert into ss_khata_entries (shop_id, customer_id, amount, note, sale_id, created_at) values (v_shop, v_cust, v_total, 'bill ' || v_bill, v_sale, v_at);
      end if;
    end loop;
  end loop;
  -- a big marriage order on credit, part paid
  insert into ss_khata_entries (shop_id, customer_id, amount, note, created_at) values
    (v_shop, khata_people[1], 4200, 'marriage order: steel plates and cups', now() - interval '4 days'),
    (v_shop, khata_people[1], -1500, 'paid', now() - interval '2 days');
  update ss_customers c set balance = coalesce((select sum(amount) from ss_khata_entries e where e.customer_id = c.id), 0) where c.shop_id = v_shop;

  -- what is left: gas lighters, small bowls and the 1.5 L cooker close to finishing
  update ss_stock set qty = 6 where shop_id = v_shop and item_id = '81598247-3d42-455c-8ae9-ba531aa5578c';
  update ss_stock set qty = 4 where shop_id = v_shop and item_id = '0b78b164-1485-4602-ac8a-57795870103a';
  update ss_stock set qty = 3 where shop_id = v_shop and item_id = 'c9b98090-2fc8-4ec3-b855-2bfbbe81b356';
  insert into ss_batches (shop_id, item_id, qty, expiry, created_at) values
    (v_shop, 'b457c700-fc2a-4f07-a98e-6e181e86e55a', 10, current_date + 11, now() - interval '5 days');
  delete from ss_papers where shop_id = v_shop;
end $$;

do $$
declare
  c_lat float8 := 13.3462431; c_lng float8 := 77.099868;
  plan jsonb;
  e jsonb; i int; v_lat float8; v_lng float8; v_at timestamptz; v_q text; v_id uuid;
begin
  perform setseed(0.51);
  if exists (select 1 from ss_searches where device_id like 'sit-c%') then return; end if;
  plan := jsonb_build_array(
    jsonb_build_array((select id from ss_items where slug = 'steel-tiffin-3'), 14, false),
    jsonb_build_array((select id from ss_items where slug = 'pressure-cooker-3l'), 11, false),
    jsonb_build_array((select id from ss_items where slug = 'brass-deepa'), 9, false),
    jsonb_build_array((select id from ss_items where slug = 'steel-thali'), 8, false),
    jsonb_build_array((select id from ss_items where slug = 'iron-kadai'), 6, false),
    jsonb_build_array('c9b98090-2fc8-4ec3-b855-2bfbbe81b356', 9, true),
    jsonb_build_array('0aeb776f-41b3-4939-a49e-3700c4aaea00', 6, true),
    jsonb_build_array('81598247-3d42-455c-8ae9-ba531aa5578c', 5, true));
  for e in select * from jsonb_array_elements(plan) loop
    v_id := (e->>0)::uuid;
    select coalesce(name_kn, name) into v_q from ss_items where id = v_id;
    for i in 1..(e->>1)::int loop
      v_lat := c_lat + (random() - 0.5) * 0.016; v_lng := c_lng + (random() - 0.5) * 0.016;
      v_at := now() - make_interval(days => floor(random() * 7)::int, mins => floor(random() * 600)::int);
      insert into ss_searches (device_id, query, item_id, lat, lng, location, found, shops_found, created_at)
        values ('sit-c' || floor(random() * 40)::int, v_q, v_id, v_lat, v_lng,
                extensions.st_setsrid(extensions.st_makepoint(v_lng, v_lat), 4326)::extensions.geography,
                (e->>2)::boolean, case when (e->>2)::boolean then 1 else 0 end, v_at);
    end loop;
  end loop;
end $$;
