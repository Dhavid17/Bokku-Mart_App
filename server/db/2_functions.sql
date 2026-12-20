-- Server functions. The phone asks, the database decides.
-- Each one has a fixed search_path and takes values as parameters, never as SQL text.

create function app.fail(p_status int, p_message text) returns void
language plpgsql stable set search_path = '' as $$
begin
  raise exception using errcode = 'PT' || p_status::text, message = p_message;
end $$;

create function app.limit_rate(p_key text, p_max int, p_every interval) returns void
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  insert into app.hits as h (key, count, resets_at) values (p_key, 1, now() + p_every)
  on conflict (key) do update set
    count = case when h.resets_at <= now() then 1 else h.count + 1 end,
    resets_at = case when h.resets_at <= now() then now() + p_every else h.resets_at end
  returning count into n;
  if n > p_max then perform app.fail(429, 'Too many tries. Wait a little and try again.'); end if;
end $$;

create function app.need_user() returns uuid
language plpgsql stable security definer set search_path = '' as $$
begin
  if app.uid() is null then perform app.fail(401, 'Sign in first.'); end if;
  if not app.verified() then perform app.fail(403, 'Confirm your email first.'); end if;
  return app.uid();
end $$;

create function app.need_staff(p_roles text[]) returns public.staff
language plpgsql stable security definer set search_path = '' as $$
declare s public.staff;
begin
  perform app.need_user();
  select * into s from public.staff where user_id = app.uid() and active and role = any (p_roles);
  if s.user_id is null then perform app.fail(403, 'This is for store staff.'); end if;
  return s;
end $$;

-- Managers must also have passed a second sign in step.
create function app.need_manager() returns public.staff
language plpgsql stable security definer set search_path = '' as $$
declare s public.staff;
begin
  s := app.need_staff(array['manager']);
  if coalesce(current_setting('app.second_step', true), '') <> 'yes' then
    perform app.fail(403, 'Managers need the code from their authenticator app.');
  end if;
  return s;
end $$;

create function app.tell(p_user uuid, p_kind text, p_title text, p_body text, p_url text default '/') returns void
language sql security definer set search_path = '' as $$
  insert into public.notifications (user_id, kind, title, body, url)
  select p_user, p_kind, p_title, p_body, p_url where p_user is not null;
$$;

create function app.naira(n int) returns text
language sql immutable set search_path = '' as $$ select '₦' || to_char(n, 'FM999,999,999') $$;

create function app.day_time() returns boolean
language sql stable set search_path = '' as $$
  select extract(hour from now() at time zone 'Africa/Lagos') between 8 and 20;
$$;

create function app.new_code() returns text
language plpgsql volatile set search_path = '' as $$
declare
  letters constant text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  b bytea; c text;
begin
  loop
    b := decode(replace(gen_random_uuid()::text, '-', ''), 'hex');
    c := '';
    -- Bytes 0 to 5 of a version 4 uuid are fully random.
    for i in 0..5 loop c := c || substr(letters, (get_byte(b, i) & 31) + 1, 1); end loop;
    exit when not exists (select 1 from public.passes where code = c);
  end loop;
  return c;
end $$;

-- Checks a list of {id, qty} and returns it clean, or refuses it.
create function app.clean_lines(p jsonb, p_store text) returns table (id text, qty int, name text, size text, price int)
language plpgsql stable security definer set search_path = '' as $$
declare n int;
begin
  if p is null or jsonb_typeof(p) <> 'array' or jsonb_array_length(p) not between 1 and 60 then
    perform app.fail(400, 'That basket cannot be read.');
  end if;
  if exists (
    select 1 from jsonb_array_elements(p) e
    where jsonb_typeof(e) <> 'object' or jsonb_typeof(e -> 'id') is distinct from 'string'
      or jsonb_typeof(e -> 'qty') is distinct from 'number' or (e ->> 'qty') !~ '^[0-9]{1,2}$' or (e ->> 'qty') ~ '^0+$'
  ) then perform app.fail(400, 'That basket cannot be read.'); end if;
  select count(distinct e ->> 'id') into n from jsonb_array_elements(p) e;
  if n <> jsonb_array_length(p) then perform app.fail(400, 'An item is in the basket twice.'); end if;

  return query
    select pr.id, (e ->> 'qty')::int, pr.name, pr.size, pr.price
    from jsonb_array_elements(p) e
    join public.products pr on pr.id = e ->> 'id' and pr.active
    left join public.stock st on st.product_id = pr.id and st.store_id = p_store
    where coalesce(st.level, 'plenty') <> 'none';
  get diagnostics n = row_count;
  if n <> jsonb_array_length(p) then perform app.fail(409, 'Something in the basket is finished at this store.'); end if;
end $$;

-- Accounts ------------------------------------------------------------------

-- Makes the shop profile the first time a confirmed person arrives, and says welcome once.
create function app.arrive(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name) select u.id, left(coalesce(u.name, ''), 60)
    from neon_auth."user" u where u.id = p_user and u."emailVerified" on conflict do nothing;
  if found then
    perform app.tell(p_user, 'welcome', 'Welcome to Bokku Mart', 'Write your list the way you say it and we will fill the basket.', '/');
  end if;
end $$;

-- Turns a sign in token into a person, for this transaction only. Nobody but the server itself may call it.
-- A session ends after 7 quiet days, or 90 days in all.
create function app.enter(p_token text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s record;
begin
  perform set_config('app.user_id', '', true), set_config('app.session_id', '', true), set_config('app.second_step', '', true);
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{20,128}$' then return null; end if;
  select x.id, x."userId" as uid, x."expiresAt" as ends, u.email into s
    from neon_auth.session x join neon_auth."user" u on u.id = x."userId"
    where x.token = p_token and x."expiresAt" > now() and x."createdAt" > now() - interval '90 days'
      and u."emailVerified" and not coalesce(u.banned, false);
  if not found then return null; end if;
  if s.ends < now() + interval '6 days' then
    update neon_auth.session set "expiresAt" = now() + interval '7 days', "updatedAt" = now() where id = s.id;
  end if;
  if not exists (select 1 from public.profiles where id = s.uid) then perform app.arrive(s.uid); end if;
  perform set_config('app.user_id', s.uid::text, true), set_config('app.session_id', s.id::text, true),
    set_config('app.second_step', case when exists (
      select 1 from app.second_passed p where p.session_id = s.id and p.at > now() - interval '12 hours') then 'yes' else '' end, true);
  return jsonb_build_object('id', s.uid, 'email', s.email);
end $$;

create function public.sign_out() returns void
language sql security definer set search_path = '' as $$
  delete from app.second_passed where session_id = nullif(current_setting('app.session_id', true), '')::uuid;
  delete from neon_auth.session where id = nullif(current_setting('app.session_id', true), '')::uuid and "userId" = app.uid();
$$;

create function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if app.uid() is null then perform app.fail(401, 'Sign in first.'); end if;
  if exists (select 1 from public.orders where user_id = app.uid() and mode = 'collect' and status in ('paid', 'packing', 'ready')) then
    perform app.fail(409, 'You have an order waiting. Collect it first, then delete your account.');
  end if;
  insert into app.audit (action) values ('account deleted');
  delete from neon_auth."user" where id = app.uid();
end $$;

create function public.save_push_token(p_token text, p_app text) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := app.need_user();
begin
  perform app.limit_rate('token:' || u, 30, '1 hour');
  insert into public.push_tokens (token, user_id, app) values (p_token, u, p_app)
  on conflict (token) do update set user_id = u, app = excluded.app, updated_at = now();
end $$;

create function public.forget_push_token(p_token text) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_tokens where token = p_token and user_id = app.uid();
$$;

-- Shopping ------------------------------------------------------------------

create function public.save_basket(p_store text, p_lines jsonb) returns void
language plpgsql security definer set search_path = '' as $$
declare u uuid := app.need_user();
begin
  perform app.limit_rate('basket:' || u, 240, '1 hour');
  if p_lines = '[]'::jsonb then
    delete from public.baskets where user_id = u;
    return;
  end if;
  perform app.clean_lines(p_lines, p_store);
  insert into public.baskets (user_id, store_id, lines) values (u, p_store, p_lines)
  on conflict (user_id) do update set store_id = excluded.store_id, lines = excluded.lines, updated_at = now(), nudges = 0;
end $$;

-- The phone sends ids and amounts only. Prices and the total come from here.
create function public.place_order(p_key uuid, p_store text, p_mode text, p_if_missing text, p_lines jsonb)
returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := app.need_user(); o public.orders;
begin
  select * into o from public.orders x where x.user_id = u and x.request_key = p_key;
  if o.id is null then
    perform app.limit_rate('order:' || u, 12, '1 hour');
    insert into public.orders (user_id, request_key, store_id, mode, if_missing, total)
      select u, p_key, p_store, p_mode, p_if_missing, sum(c.price * c.qty) from app.clean_lines(p_lines, p_store) c
      returning * into o;
    insert into public.order_lines (order_id, product_id, name, size, price, qty)
      select o.id, c.id, c.name, c.size, c.price, c.qty from app.clean_lines(p_lines, p_store) c;
  end if;
  return jsonb_build_object('id', o.id, 'total', o.total);
end $$;

create function public.ask_return(p_order uuid, p_product text, p_qty int, p_reason text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare u uuid := app.need_user(); bought int; back int; r uuid;
begin
  perform app.limit_rate('return:' || u, 10, '1 day');
  select l.qty into bought from public.order_lines l join public.orders o on o.id = l.order_id
    where o.id = p_order and o.user_id = u and o.status = 'done' and o.done_at > now() - interval '30 days'
      and l.product_id = p_product and l.state <> 'missing'
    for update of l;
  if bought is null then perform app.fail(404, 'We cannot find that item on this trip.'); end if;
  select coalesce(sum(qty), 0) into back from public.returns where order_id = p_order and product_id = p_product;
  if p_qty < 1 or p_qty > bought - back then perform app.fail(409, 'That is more than you bought.'); end if;
  insert into public.returns (user_id, order_id, product_id, qty, reason) values (u, p_order, p_product, p_qty, p_reason)
    returning returns.id into r;
  return r;
end $$;

-- What the shopper still owes for one of their own orders.
create function public.order_to_pay(p_order uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare u uuid := app.need_user(); o public.orders;
begin
  perform app.limit_rate('pay:' || u, 20, '1 hour');
  select * into o from public.orders where id = p_order and user_id = u;
  if o.id is null then perform app.fail(404, 'We cannot find that order.'); end if;
  if o.status <> 'awaiting_payment' then perform app.fail(409, 'This order is already paid.'); end if;
  return o.total;
end $$;

-- What each person sees. These run with the caller's own rights, so the row rules decide every row.

create function public.shelves(p_store text) returns jsonb
language sql stable set search_path = '' as $$
  select jsonb_build_object(
    'prices', (select coalesce(jsonb_agg(jsonb_build_object('id', id, 'price', price)), '[]') from public.products),
    'stock', (select coalesce(jsonb_object_agg(product_id, level), '{}') from public.stock where store_id = p_store and level <> 'plenty'));
$$;

create function public.my_orders() returns jsonb
language plpgsql stable set search_path = '' as $$
begin
  perform app.need_user();
  return (select coalesce(jsonb_agg(t.j order by t.created_at), '[]') from (
    select o.created_at, jsonb_build_object('id', o.id, 'storeId', o.store_id, 'mode', o.mode, 'status', o.status, 'total', o.total,
      'giveBack', o.give_back, 'ifMissing', o.if_missing, 'at', extract(epoch from coalesce(o.paid_at, o.created_at)) * 1000,
      'code', p.code, 'token', p.token,
      'lines', (select jsonb_agg(jsonb_build_object('id', l.product_id, 'qty', l.qty)) from public.order_lines l where l.order_id = o.id)) j
    from public.orders o left join public.passes p on p.order_id = o.id
    where o.status <> 'cancelled' order by o.created_at desc limit 60) t);
end $$;

create function public.my_messages(p_read boolean) returns jsonb
language plpgsql volatile set search_path = '' as $$
declare out jsonb;
begin
  perform app.need_user();
  select coalesce(jsonb_agg(jsonb_build_object('id', n.id, 'kind', n.kind, 'title', n.title, 'body', n.body, 'url', n.url,
    'at', extract(epoch from n.created_at) * 1000, 'read', n.read_at is not null) order by n.id desc), '[]') into out
    from (select * from public.notifications where kind <> 'staff' order by id desc limit 40) n;
  if p_read then update public.notifications set read_at = now() where read_at is null and kind <> 'staff'; end if;
  return out;
end $$;

create function public.say_offers(p_on boolean) returns void
language plpgsql set search_path = '' as $$
begin
  perform app.need_user();
  update public.profiles set say_offers = p_on;
end $$;

create function public.watch_stock(p_store text, p_product text, p_on boolean) returns void
language plpgsql set search_path = '' as $$
begin
  perform app.need_user();
  if p_on then insert into public.stock_watches (store_id, product_id) values (p_store, p_product) on conflict do nothing;
  else delete from public.stock_watches where store_id = p_store and product_id = p_product; end if;
end $$;

create function public.watch_price(p_product text, p_below int) returns void
language plpgsql set search_path = '' as $$
begin
  perform app.need_user();
  delete from public.price_watches where product_id = p_product;
  if p_below is not null then insert into public.price_watches (product_id, below) values (p_product, p_below); end if;
end $$;

create function public.my_job() returns jsonb
language plpgsql stable set search_path = '' as $$
begin
  perform app.need_user();
  return (select jsonb_build_object('storeId', store_id, 'role', role,
    'second', coalesce(current_setting('app.second_step', true), '') = 'yes') from public.staff where active);
end $$;

-- Server only ---------------------------------------------------------------
--  ---------------------------------------

create function public.payment_confirmed(p_event text, p_order uuid, p_kobo bigint, p_currency text) returns text
language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  insert into app.payment_events (id, order_id, outcome) values (p_event, p_order, 'started') on conflict do nothing;
  if not found then return 'seen'; end if;
  select * into o from public.orders where id = p_order for update;
  if o.id is null or o.status <> 'awaiting_payment' or p_currency <> 'NGN' or p_kobo <> o.total::bigint * 100 then
    update app.payment_events set outcome = 'refused' where id = p_event;
    return 'refused';
  end if;
  update public.orders set status = 'paid', paid_at = now() where id = o.id;
  insert into public.passes (order_id, token, code, expires_at) values (
    o.id, replace(gen_random_uuid()::text, '-', ''), app.new_code(),
    now() + case o.mode when 'aisle' then interval '30 minutes' else interval '3 days' end);
  delete from public.baskets where user_id = o.user_id;
  update app.payment_events set outcome = 'paid' where id = p_event;
  if o.mode = 'aisle' then
    perform app.tell(o.user_id, 'order', 'Paid. Your pass is ready', 'Show it at the door within 30 minutes.', '/pass/' || o.id);
  else
    perform app.tell(o.user_id, 'order', 'We have your order', 'We will tell you when someone starts packing.', '/pass/' || o.id);
    insert into public.notifications (user_id, kind, title, body, url)
      select s.user_id, 'staff', 'New order to pack', (select sum(qty) from public.order_lines where order_id = o.id) || ' items', '/'
      from public.staff s where s.store_id = o.store_id and s.active and s.role in ('packer', 'manager');
  end if;
  return 'paid';
end $$;

create function public.take_pushes(p_max int) returns table (id bigint, token text, title text, body text, url text, kind text)
language sql security definer set search_path = '' as $$
  with due as (
    select n.id from public.notifications n where n.pushed_at is null and n.created_at > now() - interval '6 hours'
    order by n.id limit least(p_max, 500) for update skip locked
  ), sent as (
    update public.notifications n set pushed_at = now() from due where n.id = due.id returning n.*
  )
  select s.id, t.token, s.title, s.body, s.url, s.kind from sent s
  join public.push_tokens t on t.user_id = s.user_id and t.app = case when s.kind = 'staff' then 'staff' else 'shopper' end;
$$;

create function public.drop_push_tokens(p_tokens text[]) returns void
language sql security definer set search_path = '' as $$
  delete from public.push_tokens where token = any (p_tokens);
$$;

create function public.hit_limit(p_key text, p_max int, p_seconds int) returns void
language sql security definer set search_path = '' as $$
  select app.limit_rate(p_key, p_max, make_interval(secs => p_seconds));
$$;

-- Store staff ---------------------------------------------------------------

-- Staff see a first name and the items. No email, no full name, no past orders.
create function public.staff_queue() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s public.staff := app.need_staff(array['packer', 'door', 'manager']);
begin
  return coalesce((
    select jsonb_agg(jsonb_build_object(
      'id', o.id, 'status', o.status, 'ifMissing', o.if_missing, 'at', extract(epoch from o.paid_at) * 1000, 'bags', o.bags,
      'who', split_part(coalesce(p.name, ''), ' ', 1), 'mine', o.packer = s.user_id,
      'lines', (select jsonb_agg(jsonb_build_object('id', l.product_id, 'qty', l.qty, 'state', l.state, 'swap', l.swap_id))
                from public.order_lines l where l.order_id = o.id)
    ) order by o.paid_at)
    from public.orders o left join public.profiles p on p.id = o.user_id
    where o.store_id = s.store_id and o.mode = 'collect' and o.status in ('paid', 'packing', 'ready')
  ), '[]'::jsonb);
end $$;

create function public.staff_start(p_order uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare s public.staff := app.need_staff(array['packer', 'manager']); u uuid;
begin
  update public.orders set status = 'packing', packer = s.user_id
    where id = p_order and store_id = s.store_id and status = 'paid' and mode = 'collect' returning user_id into u;
  if not found then return false; end if;
  perform app.tell(u, 'order', 'We are packing your order', 'We will tell you the moment it is ready.', '/pass/' || p_order);
  return true;
end $$;

create function public.staff_line(p_order uuid, p_product text, p_state text, p_swap text default null) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.staff := app.need_staff(array['packer', 'manager']); o public.orders;
begin
  select * into o from public.orders where id = p_order and store_id = s.store_id and status = 'packing' and packer = s.user_id for update;
  if o.id is null then perform app.fail(404, 'This order is not yours to pack.'); end if;
  if p_state = 'swapped' and (o.if_missing <> 'swap' or p_swap is null or not exists (
    select 1 from public.products a join public.products b on b.aisle = a.aisle
    where a.id = p_product and b.id = p_swap and b.id <> a.id and b.active)) then
    perform app.fail(409, 'Choose something from the same aisle.');
  end if;
  update public.order_lines set state = p_state, swap_id = case when p_state = 'swapped' then p_swap end
    where order_id = p_order and product_id = p_product;
  if not found then perform app.fail(404, 'That item is not on this order.'); end if;
end $$;

-- A swap never costs the shopper more. If it is cheaper, they get the difference back.
create function public.staff_ready(p_order uuid, p_bags int) returns int
language plpgsql security definer set search_path = '' as $$
declare s public.staff := app.need_staff(array['packer', 'manager']); o public.orders; back int;
begin
  select * into o from public.orders where id = p_order and store_id = s.store_id and status = 'packing' and packer = s.user_id for update;
  if o.id is null then perform app.fail(404, 'This order is not yours to pack.'); end if;
  if p_bags not between 1 and 30 then perform app.fail(400, 'Count the bags again.'); end if;
  if exists (select 1 from public.order_lines where order_id = p_order and state = 'waiting') then
    perform app.fail(409, 'Some items are not packed yet.');
  end if;
  select coalesce(sum(case l.state when 'missing' then l.price * l.qty
      when 'swapped' then greatest(0, l.price - x.price) * l.qty else 0 end), 0)
    into back from public.order_lines l left join public.products x on x.id = l.swap_id where l.order_id = p_order;
  update public.orders set status = 'ready', ready_at = now(), bags = p_bags, give_back = back where id = p_order;
  perform app.tell(o.user_id, 'order', 'Your shopping is ready',
    p_bags || case when p_bags = 1 then ' bag' else ' bags' end || ' waiting for you.'
      || case when back > 0 then ' You get ' || app.naira(back) || ' back.' else '' end, '/pass/' || p_order);
  return back;
end $$;

-- Looks, decides and marks the pass used in one step, so two doors can never accept the same pass.
create function public.staff_check(p_pass text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  s public.staff := app.need_staff(array['door', 'manager', 'packer']);
  p public.passes; o public.orders; verdict text;
  key text := upper(regexp_replace(coalesce(p_pass, ''), '\s', '', 'g'));
begin
  perform app.limit_rate('check:' || s.user_id, 60, '1 minute');
  if key ~ '^[A-HJ-NP-Z2-9]{6}$' then select * into p from public.passes where code = key for update;
  elsif key ~ '^[0-9A-F]{32}$' then select * into p from public.passes where token = lower(key) for update;
  end if;
  if p.order_id is not null then select * into o from public.orders where id = p.order_id for update; end if;

  verdict := case
    when p.order_id is null then 'unknown'
    when o.store_id <> s.store_id then 'other store'
    when p.used_at is not null then 'used'
    when p.expires_at < now() then 'expired'
    when o.mode = 'collect' and o.status <> 'ready' then 'not ready'
    else 'ok' end;
  insert into public.pass_checks (store_id, staff_id, order_id, result) values (s.store_id, s.user_id, p.order_id, verdict);

  if verdict = 'ok' then
    update public.passes set used_at = now(), used_by = s.user_id where order_id = o.id;
    update public.orders set status = 'done', done_at = now() where id = o.id;
    perform app.tell(o.user_id, 'order', 'Thank you for shopping', 'Anything wrong? Open this trip to return an item.', '/pass/' || o.id);
  end if;
  -- Nothing about the order leaves here unless this store owns it.
  if verdict in ('unknown', 'other store') then return jsonb_build_object('result', verdict); end if;
  return jsonb_build_object('result', verdict, 'mode', o.mode, 'total', o.total, 'bags', o.bags,
    'usedAt', extract(epoch from p.used_at) * 1000,
    'lines', (select jsonb_agg(jsonb_build_object('id', case when l.state = 'swapped' then l.swap_id else l.product_id end, 'qty', l.qty))
              from public.order_lines l where l.order_id = o.id and l.state <> 'missing'));
end $$;

create function public.staff_stock(p_product text, p_level text) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.staff := app.need_staff(array['packer', 'door', 'manager']);
begin
  insert into public.stock (store_id, product_id, level) values (s.store_id, p_product, p_level)
  on conflict (store_id, product_id) do update set level = excluded.level, updated_at = now();
end $$;

-- Managers ------------------------------------------------------------------

-- Starts the second step. Returns true when a key is already set up, so a thief with only the password cannot make a new one.
create function public.second_begin(p_secret text) returns boolean
language plpgsql security definer set search_path = '' as $$
declare s public.staff := app.need_staff(array['manager']);
begin
  perform app.limit_rate('second setup:' || s.user_id, 20, '1 hour');
  insert into app.second_keys as k (user_id, secret) values (s.user_id, p_secret)
    on conflict (user_id) do update set secret = excluded.secret where not k.ready;
  return not found;
end $$;

create function public.second_key() returns text
language plpgsql security definer set search_path = '' as $$
declare s public.staff := app.need_staff(array['manager']);
begin
  perform app.limit_rate('second:' || s.user_id, 8, '15 minutes');
  return (select secret from app.second_keys where user_id = s.user_id);
end $$;

-- Each code works once.
create function public.second_done(p_counter bigint) returns boolean
language plpgsql security definer set search_path = '' as $$
declare s public.staff := app.need_staff(array['manager']);
begin
  update app.second_keys set ready = true, last_counter = p_counter where user_id = s.user_id and last_counter < p_counter;
  if not found then return false; end if;
  insert into app.second_passed (session_id, user_id) values (current_setting('app.session_id')::uuid, s.user_id)
    on conflict (session_id) do update set at = now();
  insert into app.audit (actor, action) values (s.user_id, 'second step passed');
  return true;
end $$;


create function public.manager_today() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare s public.staff := app.need_manager(); since timestamptz := date_trunc('day', now() at time zone 'Africa/Lagos') at time zone 'Africa/Lagos';
begin
  return jsonb_build_object(
    'sales', (select coalesce(sum(total - give_back), 0) from public.orders where store_id = s.store_id and paid_at >= since),
    'orders', (select count(*) from public.orders where store_id = s.store_id and paid_at >= since),
    'packMinutes', (select round(avg(extract(epoch from ready_at - paid_at) / 60)) from public.orders where store_id = s.store_id and ready_at >= since),
    'passes', (select count(*) from public.pass_checks where store_id = s.store_id and at >= since),
    'stopped', (select count(*) from public.pass_checks where store_id = s.store_id and at >= since and result <> 'ok'),
    'finished', (select coalesce(jsonb_agg(product_id order by updated_at), '[]') from public.stock where store_id = s.store_id and level = 'none'),
    'returns', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'product', r.product_id, 'qty', r.qty, 'reason', r.reason)), '[]')
                from public.returns r join public.orders o on o.id = r.order_id where o.store_id = s.store_id and r.status = 'asked'));
end $$;

create function public.manager_set_staff(p_email text, p_role text, p_active boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.staff := app.need_manager(); t uuid; other public.staff;
begin
  perform app.limit_rate('team:' || s.user_id, 30, '1 hour');
  select id into t from neon_auth."user" where email = lower(trim(p_email)) and "emailVerified";
  if t is null then perform app.fail(404, 'No confirmed account uses that email.'); end if;
  if t = s.user_id then perform app.fail(409, 'Ask another manager to change your own role.'); end if;
  select * into other from public.staff where user_id = t;
  if other.user_id is not null and other.store_id <> s.store_id then perform app.fail(409, 'They work at another store.'); end if;
  perform app.arrive(t);
  insert into public.staff (user_id, store_id, role, active) values (t, s.store_id, p_role, p_active)
  on conflict (user_id) do update set role = excluded.role, active = excluded.active;
  insert into app.audit (actor, action, detail) values (s.user_id, 'staff changed', jsonb_build_object('user', t, 'role', p_role, 'active', p_active));
end $$;

create function public.manager_refund(p_return uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.staff := app.need_manager(); u uuid;
begin
  update public.returns r set status = 'refunded' from public.orders o
    where r.id = p_return and o.id = r.order_id and o.store_id = s.store_id and r.status = 'asked' returning r.user_id into u;
  if not found then perform app.fail(404, 'That return is closed.'); end if;
  insert into app.audit (actor, action, detail) values (s.user_id, 'return accepted', jsonb_build_object('return', p_return));
  perform app.tell(u, 'order', 'Your return was accepted', 'The money is on its way back to you.', '/messages');
end $$;

-- Automations ---------------------------------------------------------------

create function app.on_price_drop() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  with hit as (delete from public.price_watches where product_id = new.id and below >= new.price returning user_id, below)
  insert into public.notifications (user_id, kind, title, body, url)
    select user_id, 'offer', new.name || ' is now ' || app.naira(new.price), 'You asked for ' || app.naira(below) || ' or less.', '/product/' || new.id from hit;
  return new;
end $$;
create trigger price_drop after update of price on public.products for each row when (new.price < old.price) execute function app.on_price_drop();

create function app.on_back_in_stock() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  with hit as (delete from public.stock_watches where product_id = new.product_id and store_id = new.store_id returning user_id)
  insert into public.notifications (user_id, kind, title, body, url)
    select hit.user_id, 'offer', p.name || ' is back', 'On the shelf now at ' || s.name || '.', '/product/' || p.id
    from hit, public.products p, public.stores s where p.id = new.product_id and s.id = new.store_id;
  return new;
end $$;
create trigger back_in_stock after update of level on public.stock for each row
  when (old.level = 'none' and new.level <> 'none') execute function app.on_back_in_stock();

-- Runs every fifteen minutes. Never at night, never more than two messages for one basket.
create function app.run_reminders() returns void
language plpgsql security definer set search_path = '' as $$
begin
  if app.day_time() then
    with due as (
      update public.baskets b set nudges = b.nudges + 1 from public.profiles p
      where p.id = b.user_id and p.say_offers and (
        (b.nudges = 0 and b.updated_at < now() - interval '1 hour') or (b.nudges = 1 and b.updated_at < now() - interval '22 hours'))
      returning b.user_id, b.lines, b.nudges)
    insert into public.notifications (user_id, kind, title, body, url)
      select user_id, 'basket', case nudges when 1 then 'You left something in your basket' else 'Your basket is still here' end,
        jsonb_array_length(lines) || case when jsonb_array_length(lines) = 1 then ' item is' else ' items are' end || ' waiting. Finish in one tap.', '/basket' from due;

    insert into public.notifications (user_id, kind, title, body, url)
      select o.user_id, 'order', 'Your bags are waiting', 'Collect them before 9pm.', '/pass/' || o.id
      from public.orders o where o.status = 'ready' and o.user_id is not null and o.ready_at < now() - interval '20 hours'
        and not exists (select 1 from public.notifications n where n.user_id = o.user_id and n.title = 'Your bags are waiting' and n.url = '/pass/' || o.id);
  end if;

  insert into public.notifications (user_id, kind, title, body, url)
    select o.user_id, 'order', 'Your pass ends soon', 'Less than 15 minutes left. Head to the door.', '/pass/' || o.id
    from public.passes p join public.orders o on o.id = p.order_id
    where p.used_at is null and o.mode = 'aisle' and o.user_id is not null and p.expires_at between now() and now() + interval '15 minutes'
      and not exists (select 1 from public.notifications n where n.user_id = o.user_id and n.title = 'Your pass ends soon' and n.url = '/pass/' || o.id);

  insert into public.notifications (user_id, kind, title, body, url)
    select s.user_id, 'staff', 'An order is waiting too long', 'Nobody has started it for 15 minutes.', '/'
    from public.orders o join public.staff s on s.store_id = o.store_id and s.active and s.role in ('packer', 'manager')
    where o.status = 'paid' and o.mode = 'collect' and o.paid_at between now() - interval '35 minutes' and now() - interval '15 minutes'
      and not exists (select 1 from public.notifications n where n.user_id = s.user_id and n.title = 'An order is waiting too long' and n.created_at > now() - interval '20 minutes');

  update public.orders set status = 'cancelled' where status = 'awaiting_payment' and created_at < now() - interval '1 day';
  delete from app.second_passed where at < now() - interval '1 day';
  delete from app.hits where resets_at < now() - interval '1 day';
  delete from public.notifications where created_at < now() - interval '60 days';
end $$;

-- Who may call what ---------------------------------------------------------
revoke execute on all functions in schema app from public;
revoke execute on all functions in schema public from public;
grant execute on function app.verified(), app.uid(), app.need_user() to bokku_user;
grant execute on function public.shelves(text) to bokku_guest, bokku_user;
grant execute on function
  public.sign_out(), public.delete_my_account(), public.save_push_token(text, text), public.forget_push_token(text),
  public.save_basket(text, jsonb), public.place_order(uuid, text, text, text, jsonb), public.order_to_pay(uuid),
  public.ask_return(uuid, text, int, text), public.my_orders(), public.my_messages(boolean), public.say_offers(boolean),
  public.watch_stock(text, text, boolean), public.watch_price(text, int), public.my_job(),
  public.staff_queue(), public.staff_start(uuid), public.staff_line(uuid, text, text, text), public.staff_ready(uuid, int),
  public.staff_check(text), public.staff_stock(text, text),
  public.second_begin(text), public.second_key(), public.second_done(bigint),
  public.manager_today(), public.manager_set_staff(text, text, boolean), public.manager_refund(uuid)
to bokku_user;
grant usage on schema app to bokku_server;
grant execute on function
  public.payment_confirmed(text, uuid, bigint, text), public.take_pushes(int), public.drop_push_tokens(text[]),
  public.hit_limit(text, int, int), app.run_reminders()
to bokku_server;
