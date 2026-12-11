-- Vessel / utensil / puja-metal shops (e.g. New Chandru Metal Stores, Tumakuru) are their own shop type,
-- so what nearby people ask for (sugar, milk) is not shown to them as "things to bring".
alter table public.ss_shops drop constraint ss_shops_category_check;
alter table public.ss_shops add constraint ss_shops_category_check check (category in ('kirana','medical','hardware','electrical','agri','utensils','general'));
alter table public.ss_shop_requests drop constraint ss_shop_requests_category_check;
alter table public.ss_shop_requests add constraint ss_shop_requests_category_check check (category in ('kirana','medical','hardware','electrical','agri','utensils','general'));
