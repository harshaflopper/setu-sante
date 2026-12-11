-- Bakeries and stationery shops are their own shop types (the shops on SIT Back Gate road).
alter table public.ss_shops drop constraint if exists ss_shops_category_check;
alter table public.ss_shops add constraint ss_shops_category_check check (category in ('kirana','medical','hardware','electrical','agri','utensils','general','bakery','stationery'));
alter table public.ss_shop_requests drop constraint if exists ss_shop_requests_category_check;
alter table public.ss_shop_requests add constraint ss_shop_requests_category_check check (category in ('kirana','medical','hardware','electrical','agri','utensils','general','bakery','stationery'));
