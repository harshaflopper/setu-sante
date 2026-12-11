-- Setu Sante core schema. All objects use the ss_ prefix because this Supabase
-- project is shared with another app (it already has tables like items, orders).

create extension if not exists postgis with schema extensions;
create extension if not exists pg_trgm with schema extensions;

-- ---------------------------------------------------------------- tables
create table if not exists public.ss_shops (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  name_kn text,
  category text not null check (category in ('kirana','medical','hardware','electrical','agri','general')),
  owner_name text,
  phone text,
  landmark text,
  landmark_kn text,
  village text,
  lat double precision not null,
  lng double precision not null,
  location extensions.geography(Point, 4326),
  opens time default '07:00',
  closes time default '21:30',
  upi_id text,
  gst_mode text not null default 'none' check (gst_mode in ('none','composition','regular')),
  gstin text,
  osm_id text,
  is_demo boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.ss_items (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  name text not null,
  name_kn text,
  aliases text[] not null default '{}',
  search_text text not null default '',
  category text not null,
  unit text not null,
  hsn text,
  gst_rate numeric(5,2) not null default 0,
  mrp numeric(10,2),
  icon text,
  created_at timestamptz not null default now()
);

create table if not exists public.ss_stock (
  shop_id uuid not null references public.ss_shops(id) on delete cascade,
  item_id uuid not null references public.ss_items(id) on delete cascade,
  qty numeric(12,3) not null default 0,
  price numeric(10,2),
  source text not null default 'manual',
  updated_at timestamptz not null default now(),
  primary key (shop_id, item_id)
);

create table if not exists public.ss_stock_events (
  id bigserial primary key,
  shop_id uuid not null references public.ss_shops(id) on delete cascade,
  item_id uuid not null references public.ss_items(id) on delete cascade,
  delta numeric(12,3) not null,
  source text not null,
  ref_id uuid,
  created_at timestamptz not null default now()
);

create table if not exists public.ss_customers (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.ss_shops(id) on delete cascade,
  name text not null,
  phone text,
  balance numeric(12,2) not null default 0,
  created_at timestamptz not null default now(),
  unique (shop_id, name)
);

create table if not exists public.ss_sales (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.ss_shops(id) on delete cascade,
  bill_no integer not null,
  customer_id uuid references public.ss_customers(id),
  customer_name text,
  payment_mode text not null default 'cash' check (payment_mode in ('cash','upi','khata')),
  source text not null default 'manual' check (source in ('chit','voice','manual')),
  chit_url text,
  doc_type text not null default 'bill' check (doc_type in ('bill','bill_of_supply','tax_invoice')),
  taxable numeric(12,2) not null default 0,
  cgst numeric(12,2) not null default 0,
  sgst numeric(12,2) not null default 0,
  total numeric(12,2) not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.ss_sale_lines (
  id uuid primary key default gen_random_uuid(),
  sale_id uuid not null references public.ss_sales(id) on delete cascade,
  item_id uuid references public.ss_items(id),
  name text not null,
  qty numeric(12,3) not null,
  unit text not null,
  rate numeric(10,2) not null,
  amount numeric(12,2) not null,
  gst_rate numeric(5,2) not null default 0,
  taxable numeric(12,2) not null default 0,
  tax numeric(12,2) not null default 0
);

create table if not exists public.ss_khata_entries (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.ss_shops(id) on delete cascade,
  customer_id uuid not null references public.ss_customers(id) on delete cascade,
  amount numeric(12,2) not null,           -- + credit given, - payment received
  note text,
  sale_id uuid references public.ss_sales(id),
  created_at timestamptz not null default now()
);

create table if not exists public.ss_stock_ins (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.ss_shops(id) on delete cascade,
  supplier text,
  invoice_url text,
  lines integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.ss_searches (
  id bigserial primary key,
  device_id text,
  query text not null,
  item_id uuid references public.ss_items(id),
  lat double precision not null,
  lng double precision not null,
  location extensions.geography(Point, 4326),
  found boolean not null default false,
  shops_found integer not null default 0,
  created_at timestamptz not null default now()
);

create table if not exists public.ss_requests (
  id uuid primary key default gen_random_uuid(),
  item_id uuid not null references public.ss_items(id),
  lat double precision not null,
  lng double precision not null,
  location extensions.geography(Point, 4326),
  status text not null default 'open' check (status in ('open','fulfilled')),
  asks integer not null default 1,
  fulfilled_by uuid references public.ss_shops(id),
  fulfilled_at timestamptz,
  created_at timestamptz not null default now()
);

create table if not exists public.ss_request_members (
  request_id uuid not null references public.ss_requests(id) on delete cascade,
  device_id text not null,
  created_at timestamptz not null default now(),
  primary key (request_id, device_id)
);

create table if not exists public.ss_reservations (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.ss_shops(id) on delete cascade,
  item_id uuid not null references public.ss_items(id),
  qty numeric(12,3) not null default 1,
  device_id text not null,
  customer_name text,
  status text not null default 'pending' check (status in ('pending','accepted','declined','collected','expired')),
  expires_at timestamptz not null default now() + interval '2 hours',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.ss_notifications (
  id bigserial primary key,
  device_id text not null,
  kind text not null,
  title text not null,
  body text,
  shop_id uuid references public.ss_shops(id),
  item_id uuid references public.ss_items(id),
  read boolean not null default false,
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- geo + search text triggers
create or replace function public.ss_set_location() returns trigger
language plpgsql set search_path = public, extensions as $$
begin
  new.location := st_setsrid(st_makepoint(new.lng, new.lat), 4326)::geography;
  return new;
end $$;

drop trigger if exists ss_shops_loc on public.ss_shops;
create trigger ss_shops_loc before insert or update of lat, lng on public.ss_shops
  for each row execute function public.ss_set_location();
drop trigger if exists ss_searches_loc on public.ss_searches;
create trigger ss_searches_loc before insert or update of lat, lng on public.ss_searches
  for each row execute function public.ss_set_location();
drop trigger if exists ss_requests_loc on public.ss_requests;
create trigger ss_requests_loc before insert or update of lat, lng on public.ss_requests
  for each row execute function public.ss_set_location();

create or replace function public.ss_set_search_text() returns trigger
language plpgsql as $$
begin
  new.search_text := lower(new.name || ' ' || coalesce(new.name_kn,'') || ' ' || array_to_string(new.aliases, ' '));
  return new;
end $$;
drop trigger if exists ss_items_text on public.ss_items;
create trigger ss_items_text before insert or update on public.ss_items
  for each row execute function public.ss_set_search_text();

create index if not exists ss_shops_loc_idx on public.ss_shops using gist (location);
create index if not exists ss_searches_loc_idx on public.ss_searches using gist (location);
create index if not exists ss_searches_time_idx on public.ss_searches (created_at desc);
create index if not exists ss_requests_loc_idx on public.ss_requests using gist (location);
create index if not exists ss_items_trgm_idx on public.ss_items using gin (search_text extensions.gin_trgm_ops);
create index if not exists ss_stock_item_idx on public.ss_stock (item_id);
create index if not exists ss_events_shop_idx on public.ss_stock_events (shop_id, item_id, created_at desc);
create index if not exists ss_sales_shop_idx on public.ss_sales (shop_id, created_at desc);
create index if not exists ss_notif_device_idx on public.ss_notifications (device_id, created_at desc);
