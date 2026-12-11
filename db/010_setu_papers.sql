-- Daily Shop Paper: one edition per shop per day (facts + the words the AI wrote + later the audio bulletin).
create table if not exists public.ss_papers (
  shop_id uuid not null references public.ss_shops(id) on delete cascade,
  day date not null,
  facts jsonb not null,
  words jsonb,
  audio_url text,
  created_at timestamptz not null default now(),
  primary key (shop_id, day)
);
alter table public.ss_papers enable row level security;
drop policy if exists ss_server on public.ss_papers;
create policy ss_server on public.ss_papers for all using (ss_is_server()) with check (ss_is_server());

-- sales per day and best sellers, for the paper
create or replace function public.ss_paper_sales(p_shop uuid, p_days integer default 7)
returns jsonb language sql stable set search_path = public as $$
  with per_day as (
    select (s.created_at at time zone 'Asia/Kolkata')::date as d_day, sum(s.total) as d_total, count(*) as d_bills
    from ss_sales s where s.shop_id = p_shop and s.created_at > now() - make_interval(days => p_days + 1)
    group by 1),
  tops as (
    select e.item_id, i.name, i.name_kn, i.unit, sum(-e.delta) as q
    from ss_stock_events e join ss_items i on i.id = e.item_id
    where e.shop_id = p_shop and e.source = 'sale' and e.created_at > now() - make_interval(days => p_days)
    group by 1, 2, 3, 4 having sum(-e.delta) > 0 order by 5 desc limit 6)
  select jsonb_build_object(
    'days', coalesce((select jsonb_agg(jsonb_build_object('day', d_day, 'total', d_total, 'bills', d_bills) order by d_day) from per_day), '[]'::jsonb),
    'top', coalesce((select jsonb_agg(jsonb_build_object('item_id', item_id, 'name', name, 'name_kn', name_kn, 'unit', unit, 'qty', q) order by q desc) from tops), '[]'::jsonb));
$$;
grant execute on function public.ss_paper_sales(uuid, integer) to anon, authenticated, service_role;
