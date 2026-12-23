-- Wallet, points, weekly tasks and the daily game.
-- Runs after the first three files, and on its own to upgrade a database that already has them.
-- Every amount is decided here. A phone can ask, never tell.

-- Money in the wallet. One row per change, never edited. The balance is the sum.
create table app.wallet_moves (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  amount integer not null check (amount <> 0),
  kind text not null check (kind in ('topup', 'spend', 'refund', 'give back', 'points', 'overpaid')),
  ref text not null unique,
  note text not null,
  at timestamptz not null default now()
);
create index on app.wallet_moves (user_id, id desc);

create table app.topups (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles on delete cascade,
  amount integer not null check (amount between 500 and 100000),
  status text not null default 'waiting' check (status in ('waiting', 'paid')),
  created_at timestamptz not null default now()
);

-- Points. Earned on paid shopping, tasks and the game. Spent only by turning them into wallet money.
create table app.points_moves (
  id bigint generated always as identity primary key,
  user_id uuid not null references public.profiles on delete cascade,
  amount integer not null check (amount <> 0),
  kind text not null check (kind in ('welcome', 'shopping', 'task', 'game', 'to wallet')),
  ref text not null unique,
  note text not null,
  at timestamptz not null default now()
);
create index on app.points_moves (user_id, id desc);

-- The tasks are the same for everyone and start again every Monday.
create table public.tasks (
  id text primary key,
  title text not null,
  note text not null,
  measure text not null check (measure in ('trips', 'collect', 'aisles', 'spend', 'game days')),
  goal integer not null check (goal > 0),
  points integer not null check (points between 1 and 500),
  sort smallint not null default 0,
  active boolean not null default true
);

create table app.game_plays (
  user_id uuid not null references public.profiles on delete cascade,
  day date not null,
  picks jsonb not null,
  score smallint not null,
  primary key (user_id, day)
);

do $$
declare t text;
begin
  foreach t in array array['app.wallet_moves', 'app.topups', 'app.points_moves', 'public.tasks', 'app.game_plays'] loop
    execute format('alter table %s enable row level security', t);
    execute format('revoke all on %s from bokku_guest, bokku_user, bokku_server', t);
  end loop;
end $$;

insert into public.tasks (id, title, note, measure, goal, points, sort) values
  ('twice', 'Shop twice this week', 'Any two paid trips, in the aisle or packed for you.', 'trips', 2, 60, 1),
  ('packed', 'Let us pack it once', 'Pay for one order with Pack it for me.', 'collect', 1, 40, 2),
  ('aisles', 'Visit four aisles', 'Buy from four different aisles this week.', 'aisles', 4, 40, 3),
  ('game', 'Play Cheaper Pick on three days', 'One game a day. Every day you play counts.', 'game days', 3, 30, 4),
  ('big', 'Spend ₦25,000 this week', 'Add up every paid trip this week.', 'spend', 25000, 120, 5)
on conflict (id) do update set title = excluded.title, note = excluded.note, measure = excluded.measure,
  goal = excluded.goal, points = excluded.points, sort = excluded.sort, active = excluded.active;

-- Helpers ------------------------------------------------------------------

create function app.today() returns date
language sql stable set search_path = '' as $$ select (now() at time zone 'Africa/Lagos')::date $$;

-- Monday of this week in Lagos, as a moment.
create function app.week_start() returns timestamptz
language sql stable set search_path = '' as $$
  select date_trunc('week', now() at time zone 'Africa/Lagos') at time zone 'Africa/Lagos' $$;

create function app.balance(p_user uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(amount), 0)::int from app.wallet_moves where user_id = p_user $$;

create function app.points(p_user uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(amount), 0)::int from app.points_moves where user_id = p_user $$;

-- Points earned in the last 365 days set the level.
create function app.earned(p_user uuid) returns integer
language sql stable security definer set search_path = '' as $$
  select coalesce(sum(amount), 0)::int from app.points_moves
  where user_id = p_user and amount > 0 and at > now() - interval '365 days' $$;

create function app.level(p_earned int) returns text
language sql immutable set search_path = '' as $$
  select case when p_earned >= 6000 then 'Gold' when p_earned >= 2000 then 'Silver' else 'Blue' end $$;

-- Moves money and keeps one person's changes in line, so two taps can never spend the same naira twice.
create function app.move_money(p_user uuid, p_amount int, p_kind text, p_ref text, p_note text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_user is null or p_amount = 0 then return false; end if;
  perform 1 from public.profiles where id = p_user for update;
  if not found then return false; end if;
  if p_amount < 0 and app.balance(p_user) + p_amount < 0 then perform app.fail(409, 'There is not enough in your wallet.'); end if;
  if p_amount > 0 and app.balance(p_user) + p_amount > 300000 then perform app.fail(409, 'A wallet can hold up to ₦300,000.'); end if;
  insert into app.wallet_moves (user_id, amount, kind, ref, note) values (p_user, p_amount, p_kind, p_ref, p_note) on conflict (ref) do nothing;
  return found;
end $$;

create function app.give_points(p_user uuid, p_amount int, p_kind text, p_ref text, p_note text) returns boolean
language plpgsql security definer set search_path = '' as $$
begin
  if p_user is null or p_amount <= 0 then return false; end if;
  insert into app.points_moves (user_id, amount, kind, ref, note) values (p_user, p_amount, p_kind, p_ref, p_note) on conflict (ref) do nothing;
  return found;
end $$;

-- What happens once an order is paid, however it was paid.
create function app.mark_paid(p_order uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare o public.orders; earn int;
begin
  update public.orders set status = 'paid', paid_at = now() where id = p_order and status = 'awaiting_payment' returning * into o;
  if o.id is null then return; end if;
  insert into public.passes (order_id, token, code, expires_at) values (
    o.id, replace(gen_random_uuid()::text, '-', ''), app.new_code(),
    now() + case o.mode when 'aisle' then interval '30 minutes' else interval '3 days' end);
  delete from public.baskets where user_id = o.user_id;
  -- One point for every ₦100. Silver gets half as much again, Gold double.
  earn := floor(o.total / 100.0 * case app.level(app.earned(o.user_id)) when 'Gold' then 2 when 'Silver' then 1.5 else 1 end);
  perform app.give_points(o.user_id, earn, 'shopping', 'order:' || o.id, 'Shopping on ' || to_char(now() at time zone 'Africa/Lagos', 'DD Mon'));
  if o.mode = 'aisle' then
    perform app.tell(o.user_id, 'order', 'Paid. Your pass is ready', 'Show it at the door within 30 minutes. You earned ' || earn || ' points.', '/pass/' || o.id);
  else
    perform app.tell(o.user_id, 'order', 'We have your order', 'We will tell you when someone starts packing. You earned ' || earn || ' points.', '/pass/' || o.id);
    insert into public.notifications (user_id, kind, title, body, url)
      select s.user_id, 'staff', 'New order to pack', (select sum(qty) from public.order_lines where order_id = o.id) || ' items', '/'
      from public.staff s where s.store_id = o.store_id and s.active and s.role in ('packer', 'manager');
  end if;
end $$;

-- Payments ------------------------------------------------------------------

-- Paystack, or practice mode. Money for an order that was already paid goes to the wallet, so it is never lost.
create or replace function public.payment_confirmed(p_event text, p_order uuid, p_kobo bigint, p_currency text) returns text
language plpgsql security definer set search_path = '' as $$
declare o public.orders;
begin
  insert into app.payment_events (id, order_id, outcome) values (p_event, p_order, 'started') on conflict do nothing;
  if not found then return 'seen'; end if;
  select * into o from public.orders where id = p_order for update;
  if o.id is null or p_currency <> 'NGN' or p_kobo <> o.total::bigint * 100 then
    update app.payment_events set outcome = 'refused' where id = p_event;
    return 'refused';
  end if;
  if o.status <> 'awaiting_payment' then
    if o.user_id is not null and p_kobo % 100 = 0 then
      perform app.move_money(o.user_id, (p_kobo / 100)::int, 'overpaid', 'overpaid:' || p_event, 'Paid twice for one order');
      perform app.tell(o.user_id, 'wallet', 'That order was already paid', app.naira((p_kobo / 100)::int) || ' is in your wallet.', '/wallet');
    end if;
    update app.payment_events set outcome = 'to wallet' where id = p_event;
    return 'to wallet';
  end if;
  perform app.mark_paid(o.id);
  update app.payment_events set outcome = 'paid' where id = p_event;
  return 'paid';
end $$;

create function public.pay_with_wallet(p_order uuid) returns boolean
language plpgsql security definer set search_path = '' as $$
declare u uuid := app.need_user(); o public.orders;
begin
  perform app.limit_rate('pay:' || u, 20, '1 hour');
  select * into o from public.orders where id = p_order and user_id = u for update;
  if o.id is null then perform app.fail(404, 'We cannot find that order.'); end if;
  if o.status <> 'awaiting_payment' then perform app.fail(409, 'This order is already paid.'); end if;
  perform app.move_money(u, -o.total, 'spend', 'order:' || o.id, 'Shopping at ' || (select name from public.stores where id = o.store_id));
  perform app.mark_paid(o.id);
  return true;
end $$;

create function public.topup_start(p_amount int) returns uuid
language plpgsql security definer set search_path = '' as $$
declare u uuid := app.need_user(); t uuid;
begin
  perform app.limit_rate('topup:' || u, 10, '1 hour');
  if p_amount is null or p_amount not between 500 and 100000 then perform app.fail(400, 'Add between ₦500 and ₦100,000 at a time.'); end if;
  if app.balance(u) + p_amount > 300000 then perform app.fail(409, 'A wallet can hold up to ₦300,000.'); end if;
  insert into app.topups (user_id, amount) values (u, p_amount) returning id into t;
  return t;
end $$;

-- Server only. The amount paid must match the amount asked for, to the kobo.
create function public.topup_confirmed(p_event text, p_topup uuid, p_kobo bigint, p_currency text) returns text
language plpgsql security definer set search_path = '' as $$
declare t app.topups;
begin
  insert into app.payment_events (id, order_id, outcome) values (p_event, p_topup, 'started') on conflict do nothing;
  if not found then return 'seen'; end if;
  update app.topups set status = 'paid' where id = p_topup and status = 'waiting' and p_currency = 'NGN' and p_kobo = amount::bigint * 100 returning * into t;
  if t.id is null then
    update app.payment_events set outcome = 'refused' where id = p_event;
    return 'refused';
  end if;
  insert into app.wallet_moves (user_id, amount, kind, ref, note) values (t.user_id, t.amount, 'topup', 'topup:' || t.id, 'Added with a card');
  perform app.tell(t.user_id, 'wallet', app.naira(t.amount) || ' is in your wallet', 'Pay for shopping with it in one tap.', '/wallet');
  update app.payment_events set outcome = 'paid' where id = p_event;
  return 'paid';
end $$;

-- What the shopper's top up is for, so the server can start a card payment for exactly that.
create function public.topup_to_pay(p_topup uuid) returns integer
language plpgsql security definer set search_path = '' as $$
declare u uuid := app.need_user(); n int;
begin
  select amount into n from app.topups where id = p_topup and user_id = u and status = 'waiting';
  if n is null then perform app.fail(404, 'That top up is closed.'); end if;
  return n;
end $$;

-- Money back now lands in the wallet straight away ---------------------------

create or replace function public.staff_ready(p_order uuid, p_bags int) returns int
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
  if back > 0 then perform app.move_money(o.user_id, back, 'give back', 'give back:' || o.id, 'Items we could not pack'); end if;
  perform app.tell(o.user_id, 'order', 'Your shopping is ready',
    p_bags || case when p_bags = 1 then ' bag' else ' bags' end || ' waiting for you.'
      || case when back > 0 then ' ' || app.naira(back) || ' for what we could not find is in your wallet.' else '' end, '/pass/' || p_order);
  return back;
end $$;

create or replace function public.manager_refund(p_return uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.staff := app.need_manager(); r public.returns; n int;
begin
  update public.returns x set status = 'refunded' from public.orders o
    where x.id = p_return and o.id = x.order_id and o.store_id = s.store_id and x.status = 'asked' returning x.* into r;
  if r.id is null then perform app.fail(404, 'That return is closed.'); end if;
  -- Never more than they paid for that item.
  select l.price * least(l.qty, r.qty) into n from public.order_lines l where l.order_id = r.order_id and l.product_id = r.product_id;
  perform app.move_money(r.user_id, coalesce(n, 0), 'refund', 'return:' || r.id, 'Return accepted');
  insert into app.audit (actor, action, detail) values (s.user_id, 'return accepted', jsonb_build_object('return', p_return, 'amount', n));
  perform app.tell(r.user_id, 'wallet', 'Your return was accepted', app.naira(coalesce(n, 0)) || ' is in your wallet.', '/wallet');
end $$;

create or replace function public.delete_my_account() returns void
language plpgsql security definer set search_path = '' as $$
declare left_over int;
begin
  if app.uid() is null then perform app.fail(401, 'Sign in first.'); end if;
  if exists (select 1 from public.orders where user_id = app.uid() and mode = 'collect' and status in ('paid', 'packing', 'ready')) then
    perform app.fail(409, 'You have an order waiting. Collect it first, then delete your account.');
  end if;
  left_over := app.balance(app.uid());
  if left_over > 0 then perform app.fail(409, 'You still have ' || app.naira(left_over) || ' in your wallet. Spend it first, then delete your account.'); end if;
  insert into app.audit (action) values ('account deleted');
  delete from neon_auth."user" where id = app.uid();
end $$;

-- The welcome gift comes with the first visit.
create or replace function app.arrive(p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, name) select u.id, left(coalesce(u.name, ''), 60)
    from neon_auth."user" u where u.id = p_user and u."emailVerified" on conflict do nothing;
  if found then
    perform app.give_points(p_user, 100, 'welcome', 'welcome:' || p_user, 'Welcome gift');
    perform app.tell(p_user, 'welcome', 'Welcome to Bokku Mart', 'Write your list the way you say it and we will fill the basket. 100 points are yours to start.', '/');
  end if;
end $$;

-- Points and tasks ------------------------------------------------------------

create function app.progress(p_user uuid, p_measure text) returns integer
language sql stable security definer set search_path = '' as $$
  select case p_measure
    when 'trips' then (select count(*) from public.orders where user_id = p_user and paid_at >= app.week_start())
    when 'collect' then (select count(*) from public.orders where user_id = p_user and mode = 'collect' and paid_at >= app.week_start())
    when 'spend' then (select coalesce(sum(total - give_back), 0) from public.orders where user_id = p_user and paid_at >= app.week_start())
    when 'aisles' then (select count(distinct p.aisle) from public.orders o join public.order_lines l on l.order_id = o.id
                        join public.products p on p.id = l.product_id where o.user_id = p_user and o.paid_at >= app.week_start())
    when 'game days' then (select count(*) from app.game_plays where user_id = p_user and day >= (app.week_start() at time zone 'Africa/Lagos')::date)
  end::int $$;

create function public.claim_task(p_task text) returns integer
language plpgsql security definer set search_path = '' as $$
declare u uuid := app.need_user(); t public.tasks;
begin
  perform app.limit_rate('claim:' || u, 30, '1 hour');
  select * into t from public.tasks where id = p_task and active;
  if t.id is null then perform app.fail(404, 'That task is gone.'); end if;
  if app.progress(u, t.measure) < t.goal then perform app.fail(409, 'Not done yet. Keep going.'); end if;
  if not app.give_points(u, t.points, 'task', 'task:' || t.id || ':' || to_char(app.week_start() at time zone 'Africa/Lagos', 'IYYY-IW'), t.title) then
    perform app.fail(409, 'You already got the points for this one. New tasks start on Monday.');
  end if;
  return t.points;
end $$;

-- 500 points become ₦500, in steps of 500.
create function public.redeem_points(p_blocks int) returns integer
language plpgsql security definer set search_path = '' as $$
declare u uuid := app.need_user(); n int;
begin
  perform app.limit_rate('redeem:' || u, 10, '1 hour');
  if p_blocks is null or p_blocks not between 1 and 100 then perform app.fail(400, 'Choose how many points to use.'); end if;
  n := p_blocks * 500;
  perform 1 from public.profiles where id = u for update;
  if app.points(u) < n then perform app.fail(409, 'You need ' || n || ' points for that.'); end if;
  insert into app.points_moves (user_id, amount, kind, ref, note) values (u, -n, 'to wallet', 'redeem:' || gen_random_uuid(), 'Turned into wallet money');
  perform app.move_money(u, n, 'points', 'points:' || gen_random_uuid(), n || ' points');
  return n;
end $$;

-- The daily game: which of two things costs less. The same five pairs for everyone that day.
create function app.game_rounds(p_day date) returns table (a text, b text)
language sql stable security definer set search_path = '' as $$
  with pick as (
    select id, price, row_number() over (order by md5(p_day::text || id)) n from public.products where active)
  select x.id, y.id from pick x join pick y on y.n = x.n + 1
  where x.n % 2 = 1 and x.price <> y.price order by x.n limit 5 $$;

create function public.game_today() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := app.need_user(); g app.game_plays;
begin
  select * into g from app.game_plays where user_id = u and day = app.today();
  return jsonb_build_object(
    'day', app.today(),
    'rounds', (select jsonb_agg(jsonb_build_array(a, b)) from app.game_rounds(app.today())),
    'played', g.user_id is not null,
    'score', g.score,
    'picks', g.picks,
    'answers', case when g.user_id is null then null else (
      select jsonb_agg(case when pa.price < pb.price then r.a else r.b end) from app.game_rounds(app.today()) r
      join public.products pa on pa.id = r.a join public.products pb on pb.id = r.b) end);
end $$;

create function public.game_play(p_picks jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare u uuid := app.need_user(); right_ones int := 0; ans jsonb; pts int;
begin
  perform app.limit_rate('game:' || u, 10, '1 hour');
  if jsonb_typeof(p_picks) <> 'array' or jsonb_array_length(p_picks) <> 5 then perform app.fail(400, 'Answer all five.'); end if;
  select jsonb_agg(case when pa.price < pb.price then r.a else r.b end) into ans
    from app.game_rounds(app.today()) r join public.products pa on pa.id = r.a join public.products pb on pb.id = r.b;
  select count(*) into right_ones from jsonb_array_elements_text(ans) with ordinality a(v, i)
    join jsonb_array_elements_text(p_picks) with ordinality p(v, i) using (i) where a.v = p.v;
  insert into app.game_plays (user_id, day, picks, score) values (u, app.today(), p_picks, right_ones) on conflict do nothing;
  if not found then perform app.fail(409, 'You played today. Come back tomorrow.'); end if;
  pts := right_ones * 4 + case when right_ones = 5 then 10 else 0 end;
  perform app.give_points(u, pts, 'game', 'game:' || app.today(), 'Cheaper Pick, ' || right_ones || ' of 5');
  return jsonb_build_object('score', right_ones, 'points', pts, 'answers', ans);
end $$;

-- Everything for the wallet and rewards screen in one call.
create function public.my_rewards() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare u uuid := app.need_user(); e int := app.earned(u); streak int := 0; d date := app.today();
begin
  if not exists (select 1 from app.game_plays where user_id = u and day = d) then d := d - 1; end if;
  while exists (select 1 from app.game_plays where user_id = u and day = d) loop streak := streak + 1; d := d - 1; end loop;
  return jsonb_build_object(
    'balance', app.balance(u),
    'points', app.points(u),
    'earned', e,
    'level', app.level(e),
    'next', case app.level(e) when 'Blue' then 2000 when 'Silver' then 6000 end,
    'streak', streak,
    'playedToday', exists (select 1 from app.game_plays where user_id = u and day = app.today()),
    'money', (select coalesce(jsonb_agg(jsonb_build_object('amount', amount, 'kind', kind, 'note', note, 'at', extract(epoch from at) * 1000) order by id desc), '[]')
              from (select * from app.wallet_moves where user_id = u order by id desc limit 30) m),
    'pointsLog', (select coalesce(jsonb_agg(jsonb_build_object('amount', amount, 'kind', kind, 'note', note, 'at', extract(epoch from at) * 1000) order by id desc), '[]')
              from (select * from app.points_moves where user_id = u order by id desc limit 30) m),
    'tasks', (select coalesce(jsonb_agg(jsonb_build_object('id', t.id, 'title', t.title, 'note', t.note, 'goal', t.goal, 'points', t.points,
              'progress', least(app.progress(u, t.measure), t.goal),
              'claimed', exists (select 1 from app.points_moves p where p.user_id = u
                and p.ref = 'task:' || t.id || ':' || to_char(app.week_start() at time zone 'Africa/Lagos', 'IYYY-IW'))) order by t.sort), '[]')
              from public.tasks t where t.active));
end $$;

-- Managers --------------------------------------------------------------------

-- A new price goes out to every store, so it moves at most by half each time and leaves a record.
create function public.manager_set_price(p_product text, p_price int) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.staff := app.need_manager(); old int;
begin
  perform app.limit_rate('price:' || s.user_id, 40, '1 hour');
  select price into old from public.products where id = p_product and active for update;
  if old is null then perform app.fail(404, 'We cannot find that product.'); end if;
  if p_price is null or p_price < 50 or p_price > 500000 or p_price < old / 2 or p_price > old * 2 then
    perform app.fail(400, 'A new price can be half or double the old one at most.');
  end if;
  update public.products set price = p_price where id = p_product;
  insert into app.audit (actor, action, detail) values (s.user_id, 'price changed', jsonb_build_object('product', p_product, 'from', old, 'to', p_price));
end $$;

create or replace function public.manager_today() returns jsonb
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
    'walletPaid', (select count(*) from app.wallet_moves m join public.orders o on m.ref = 'order:' || o.id
                   where o.store_id = s.store_id and o.paid_at >= since),
    'givenBack', (select coalesce(sum(give_back), 0) from public.orders where store_id = s.store_id and ready_at >= since),
    'prices', (select jsonb_object_agg(id, price) from public.products where active),
    'packers', (select coalesce(jsonb_agg(jsonb_build_object('name', split_part(p.name, ' ', 1), 'orders', x.n, 'minutes', x.m) order by x.n desc), '[]')
                from (select packer, count(*) n, round(avg(extract(epoch from ready_at - paid_at) / 60)) m from public.orders
                      where store_id = s.store_id and ready_at >= since and packer is not null group by packer) x
                join public.profiles p on p.id = x.packer),
    'returns', (select coalesce(jsonb_agg(jsonb_build_object('id', r.id, 'product', r.product_id, 'qty', r.qty, 'reason', r.reason,
                  'amount', l.price * least(l.qty, r.qty))), '[]')
                from public.returns r join public.orders o on o.id = r.order_id
                join public.order_lines l on l.order_id = r.order_id and l.product_id = r.product_id
                where o.store_id = s.store_id and r.status = 'asked'));
end $$;

-- Who may call what -----------------------------------------------------------
revoke execute on all functions in schema app from public;
revoke execute on all functions in schema public from public;
grant execute on function
  public.pay_with_wallet(uuid), public.topup_start(int), public.topup_to_pay(uuid), public.claim_task(text),
  public.redeem_points(int), public.game_today(), public.game_play(jsonb), public.my_rewards(), public.manager_set_price(text, int)
to bokku_user;
grant execute on function public.topup_confirmed(text, uuid, bigint, text) to bokku_server;
