-- Everything is closed first. Each grant below opens one thing on purpose.
-- Three roles with no password. The server steps down into one of them before it touches any data:
-- bokku_guest has not signed in, bokku_user has, bokku_server handles payments and phone messages.
do $$ begin
  create role bokku_guest nologin; create role bokku_user nologin; create role bokku_server nologin;
exception when duplicate_object then null; end $$;
grant bokku_guest, bokku_user, bokku_server to current_user with set true, inherit false;
revoke all on schema public from public;
grant usage on schema public to bokku_guest, bokku_user, bokku_server;
create schema if not exists app;
revoke all on schema app from public;

alter default privileges revoke execute on functions from public;

-- Who is asking. app.enter() sets this from a checked sign in token, for one transaction only.
create function app.uid() returns uuid
language sql stable set search_path = '' as $$ select nullif(current_setting('app.user_id', true), '')::uuid $$;

create table public.stores (
  id text primary key check (id ~ '^[a-z0-9]{2,20}$'),
  name text not null,
  address text not null,
  lat double precision not null,
  lng double precision not null
);

create table public.products (
  id text primary key check (id ~ '^[a-z0-9]{2,30}$'),
  name text not null,
  size text not null,
  price integer not null check (price > 0),
  aisle text not null,
  barcode text not null unique,
  active boolean not null default true
);

create table public.stock (
  store_id text not null references public.stores on delete cascade,
  product_id text not null references public.products on delete cascade,
  level text not null default 'plenty' check (level in ('none', 'few', 'plenty')),
  updated_at timestamptz not null default now(),
  primary key (store_id, product_id)
);

-- Names, emails and password hashes live in neon_auth, which Neon runs. Deleting a person there deletes them here.
create table public.profiles (
  id uuid primary key references neon_auth."user" (id) on delete cascade,
  name text not null default '' check (char_length(name) <= 60),
  store_id text references public.stores,
  say_offers boolean not null default true,
  say_refills boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.staff (
  user_id uuid primary key references public.profiles on delete cascade,
  store_id text not null references public.stores,
  role text not null check (role in ('packer', 'door', 'manager')),
  active boolean not null default true,
  created_at timestamptz not null default now()
);

create table public.baskets (
  user_id uuid primary key references public.profiles on delete cascade,
  store_id text not null references public.stores,
  lines jsonb not null default '[]',
  updated_at timestamptz not null default now(),
  nudges smallint not null default 0
);

create table public.orders (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles on delete set null,
  request_key uuid not null,
  store_id text not null references public.stores,
  mode text not null check (mode in ('aisle', 'collect')),
  if_missing text not null default 'swap' check (if_missing in ('swap', 'refund')),
  status text not null default 'awaiting_payment'
    check (status in ('awaiting_payment', 'paid', 'packing', 'ready', 'done', 'cancelled')),
  total integer not null check (total > 0),
  give_back integer not null default 0 check (give_back >= 0),
  bags smallint,
  packer uuid references public.profiles on delete set null,
  created_at timestamptz not null default now(),
  paid_at timestamptz,
  ready_at timestamptz,
  done_at timestamptz,
  unique (user_id, request_key)
);
create index on public.orders (store_id, status, paid_at);
create index on public.orders (packer);

create table public.order_lines (
  order_id uuid not null references public.orders on delete cascade,
  product_id text not null references public.products,
  name text not null,
  size text not null,
  price integer not null,
  qty smallint not null check (qty between 1 and 99),
  state text not null default 'waiting' check (state in ('waiting', 'packed', 'swapped', 'missing')),
  swap_id text references public.products,
  primary key (order_id, product_id)
);
create index on public.order_lines (product_id);
create index on public.order_lines (swap_id);

-- A pass row exists only after the payment company confirms the money.
create table public.passes (
  order_id uuid primary key references public.orders on delete cascade,
  token text not null unique,
  code text not null unique check (code ~ '^[A-HJ-NP-Z2-9]{6}$'),
  expires_at timestamptz not null,
  used_at timestamptz,
  used_by uuid references public.profiles on delete set null
);
create index on public.passes (used_by);

create table public.pass_checks (
  id bigint generated always as identity primary key,
  store_id text not null references public.stores,
  staff_id uuid references public.profiles on delete set null,
  order_id uuid references public.orders on delete set null,
  result text not null,
  at timestamptz not null default now()
);
create index on public.pass_checks (store_id, at);
create index on public.pass_checks (staff_id);
create index on public.pass_checks (order_id);

create table public.returns (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles on delete set null,
  order_id uuid not null references public.orders on delete cascade,
  product_id text not null references public.products,
  qty smallint not null check (qty between 1 and 99),
  reason text not null check (reason in ('spoilt', 'damaged', 'wrong item', 'not happy')),
  status text not null default 'asked' check (status in ('asked', 'refunded')),
  created_at timestamptz not null default now()
);
create index on public.returns (user_id);
create index on public.returns (order_id, product_id);

create table public.notifications (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  kind text not null,
  title text not null,
  body text not null,
  url text not null default '/',
  created_at timestamptz not null default now(),
  read_at timestamptz,
  pushed_at timestamptz
);
create index on public.notifications (user_id, created_at desc);
create index on public.notifications (id) where pushed_at is null;

create table public.push_tokens (
  token text primary key check (token ~ '^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,64}\]$'),
  user_id uuid not null references public.profiles on delete cascade,
  app text not null check (app in ('shopper', 'staff')),
  updated_at timestamptz not null default now()
);
create index on public.push_tokens (user_id);

create table public.price_watches (
  user_id uuid not null default app.uid() references public.profiles on delete cascade,
  product_id text not null references public.products on delete cascade,
  below integer not null check (below > 0),
  primary key (user_id, product_id)
);
create index on public.price_watches (product_id);

create table public.stock_watches (
  user_id uuid not null default app.uid() references public.profiles on delete cascade,
  store_id text not null references public.stores on delete cascade,
  product_id text not null references public.products on delete cascade,
  primary key (user_id, store_id, product_id)
);
create index on public.stock_watches (store_id, product_id);

-- Private tables. Nobody reaches these through the API.
create table app.payment_events (
  id text primary key,
  order_id uuid,
  outcome text not null,
  at timestamptz not null default now()
);
create table app.hits (
  key text primary key,
  count integer not null,
  resets_at timestamptz not null
);
create table app.audit (
  id bigint generated always as identity primary key,
  actor uuid,
  action text not null,
  detail jsonb not null default '{}',
  at timestamptz not null default now()
);

-- Managers type a second code. The key is stored scrambled, and the server holds what opens it.
create table app.second_keys (
  user_id uuid primary key references public.profiles on delete cascade,
  secret text not null,
  ready boolean not null default false,
  last_counter bigint not null default 0
);
create table app.second_passed (
  session_id uuid primary key,
  user_id uuid not null references public.profiles on delete cascade,
  at timestamptz not null default now()
);
create index on app.second_passed (user_id);

-- Row level security on every table, with no exception.
do $$
declare t record;
begin
  for t in select schemaname, tablename from pg_tables where schemaname in ('public', 'app') loop
    execute format('alter table %I.%I enable row level security', t.schemaname, t.tablename);
    execute format('revoke all on %I.%I from bokku_guest, bokku_user', t.schemaname, t.tablename);
  end loop;
end $$;

create function app.verified() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from neon_auth."user" where id = app.uid() and "emailVerified" and not coalesce(banned, false));
$$;
grant usage on schema app to bokku_user;
grant execute on function app.verified(), app.uid() to bokku_user;

-- Shop window: anyone may look, nobody may write.
grant select on public.stores, public.products, public.stock to bokku_guest, bokku_user;
create policy "anyone can see stores" on public.stores for select to bokku_guest, bokku_user using (true);
create policy "anyone can see live products" on public.products for select to bokku_guest, bokku_user using (active);
create policy "anyone can see stock" on public.stock for select to bokku_guest, bokku_user using (true);

-- Personal data: only the owner, and only the columns they may change.
grant select on public.profiles, public.baskets, public.orders, public.order_lines, public.passes,
  public.returns, public.notifications, public.staff to bokku_user;
grant update (name, store_id, say_offers, say_refills) on public.profiles to bokku_user;
grant update (read_at) on public.notifications to bokku_user;
grant select, insert, delete on public.price_watches, public.stock_watches to bokku_user;

create policy "own profile" on public.profiles for select to bokku_user using (id = (select app.uid()));
create policy "change own profile" on public.profiles for update to bokku_user
  using (id = (select app.uid())) with check (id = (select app.uid()));
create policy "own basket" on public.baskets for select to bokku_user using (user_id = (select app.uid()));
create policy "own orders" on public.orders for select to bokku_user using (user_id = (select app.uid()));
create policy "own order lines" on public.order_lines for select to bokku_user
  using (exists (select 1 from public.orders o where o.id = order_id and o.user_id = (select app.uid())));
create policy "own passes" on public.passes for select to bokku_user
  using (exists (select 1 from public.orders o where o.id = order_id and o.user_id = (select app.uid())));
create policy "own returns" on public.returns for select to bokku_user using (user_id = (select app.uid()));
create policy "own messages" on public.notifications for select to bokku_user using (user_id = (select app.uid()));
create policy "mark own messages read" on public.notifications for update to bokku_user
  using (user_id = (select app.uid())) with check (user_id = (select app.uid()));
create policy "own staff record" on public.staff for select to bokku_user using (user_id = (select app.uid()));
create policy "see own price alerts" on public.price_watches for select to bokku_user using (user_id = (select app.uid()));
create policy "add own price alerts" on public.price_watches for insert to bokku_user
  with check (user_id = (select app.uid()) and (select app.verified()));
create policy "remove own price alerts" on public.price_watches for delete to bokku_user using (user_id = (select app.uid()));
create policy "see own stock alerts" on public.stock_watches for select to bokku_user using (user_id = (select app.uid()));
create policy "add own stock alerts" on public.stock_watches for insert to bokku_user
  with check (user_id = (select app.uid()) and (select app.verified()));
create policy "remove own stock alerts" on public.stock_watches for delete to bokku_user using (user_id = (select app.uid()));
