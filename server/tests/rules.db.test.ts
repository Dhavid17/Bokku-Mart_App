// Attacks the database the way a stranger, a shopper and a dishonest staff member would.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { randomUUID } from 'node:crypto';
import test, { after, before } from 'node:test';
import pg from 'pg';

const url = process.env.TEST_DB ?? 'postgres://postgres@127.0.0.1:5432/postgres';
const name = `bokku_${process.pid}`;
const root = new URL('../', import.meta.url);
let db: pg.Client;
const id: Record<string, string> = {};

type Who = { role: 'bokku_guest' | 'bokku_user' | 'bokku_server'; token?: string };
const token: Record<string, string> = {};
async function as<T = any>(who: Who, sql: string, args: unknown[] = []): Promise<T[]> {
  await db.query('begin');
  try {
    await db.query('select app.enter($1)', [who.token ?? null]);
    await db.query(`set local role ${who.role}`);
    const r = await db.query(sql, args);
    await db.query('commit');
    return r.rows;
  } catch (e) { await db.query('rollback'); throw e; }
}
const anon: Who = { role: 'bokku_guest' };
const server: Who = { role: 'bokku_server' };
const me = (n: string): Who => ({ role: 'bokku_user', token: token[n] });
const no = (p: Promise<unknown>, code: string | RegExp) =>
  assert.rejects(p, (e: any) => (typeof code === 'string' ? e.code === code : code.test(e.message)) || assert.fail(`${e.code} ${e.message}`));
const DENIED = '42501';

async function order(who: string, mode = 'collect', lines = [{ id: 'bread', qty: 2 }, { id: 'rice10', qty: 1 }]) {
  const [o] = await as(me(who), 'select r.* from jsonb_to_record(public.place_order($1, $2, $3, $4, $5)) r(id uuid, total int)', [randomUUID(), 'ketu', mode, 'swap', JSON.stringify(lines)]);
  return o as { id: string; total: number };
}
const pay = async (o: { id: string; total: number }, event = randomUUID(), kobo = o.total * 100, cur = 'NGN') =>
  (await as(server, 'select public.payment_confirmed($1, $2, $3, $4) r', [event, o.id, kobo, cur]))[0].r;
const wallet = async (n: string) => (await as(me(n), 'select public.my_rewards() r'))[0].r.balance as number;
const points = async (n: string) => (await as(me(n), 'select public.my_rewards() r'))[0].r.points as number;
const check = async (who: Who, pass: string) => (await as(who, 'select public.staff_check($1) r', [pass]))[0].r;
const passOf = async (who: string, oid: string) => (await as(me(who), 'select * from public.passes where order_id = $1', [oid]))[0];

before(async () => {
  const boss = new pg.Client(url);
  await boss.connect();
  await boss.query(`create database ${name}`);
  await boss.end();
  db = new pg.Client(url.replace(/\/[^/]*$/, `/${name}`));
  await db.connect();
  await db.query(readFileSync(new URL('tests/shim.sql', root), 'utf8'));
  for (const f of readdirSync(new URL('db/', root)).filter((f) => /^\d/.test(f)).sort()) await db.query(readFileSync(new URL(`db/${f}`, root), 'utf8'));
  for (const n of ['ada', 'bola', 'packer', 'packer2', 'door', 'boss', 'faraway', 'newbie']) {
    id[n] = randomUUID();
    token[n] = randomUUID();
    await db.query('insert into neon_auth."user" (id, email, name, "emailVerified") values ($1, $2, $3, $4)', [id[n], `${n}@test.ng`, `${n} Surname`, n !== 'newbie']);
    await db.query('insert into neon_auth.session (token, "userId") values ($1, $2)', [token[n], id[n]]);
    await db.query('select app.enter($1)', [token[n]]);
  }
  for (const [n, s, r] of [['packer', 'ketu', 'packer'], ['packer2', 'ketu', 'packer'], ['door', 'ketu', 'door'], ['boss', 'ketu', 'manager'], ['faraway', 'ago', 'door']])
    await db.query('insert into public.staff (user_id, store_id, role) values ($1, $2, $3)', [id[n], s, r]);
});
after(async () => {
  await db?.end();
  const boss = new pg.Client(url);
  await boss.connect();
  await boss.query(`drop database if exists ${name}`);
  await boss.end();
});

test('every table has row level security and a fixed search path guards every function', async () => {
  const open = await db.query(`select relname from pg_class c join pg_namespace n on n.oid = c.relnamespace where nspname in ('public', 'app') and relkind = 'r' and not relrowsecurity`);
  assert.deepEqual(open.rows, []);
  const loose = await db.query(`select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where nspname in ('public', 'app') and not coalesce(proconfig::text like '%search_path=%', false)`);
  assert.deepEqual(loose.rows, []);
});

test('a stranger sees the shelves and nothing else', async () => {
  assert.ok((await as(anon, 'select * from public.products')).length > 30);
  for (const t of ['profiles', 'orders', 'order_lines', 'passes', 'staff', 'notifications', 'push_tokens', 'returns', 'baskets', 'pass_checks'])
    await no(as(anon, `select * from public.${t}`), DENIED);
  await no(as(anon, 'select * from app.audit'), DENIED);
  await no(as(anon, `update public.products set price = 1`), DENIED);
  const { rows } = await db.query(`select p.oid::regprocedure::text f from pg_proc p join pg_namespace n on n.oid = p.pronamespace where nspname in ('public', 'app') and has_function_privilege('bokku_guest', p.oid, 'execute')`);
  assert.deepEqual(rows.map((r) => r.f), ['shelves(text)'], 'a stranger can call one thing');
  await no(as({ role: 'bokku_guest', token: token.ada }, 'select * from public.orders'), DENIED);
  await no(as(anon, 'select * from neon_auth.session'), DENIED);
});

test('shoppers cannot call server only or helper functions', async () => {
  const { rows } = await db.query(`select proname from pg_proc p join pg_namespace n on n.oid = p.pronamespace where nspname in ('public', 'app') and has_function_privilege('bokku_user', p.oid, 'execute') order by 1`);
  const names = rows.map((r) => r.proname);
  for (const f of ['payment_confirmed', 'take_pushes', 'drop_push_tokens', 'hit_limit', 'tell', 'need_manager', 'enter', 'arrive', 'run_reminders']) assert.ok(!names.includes(f), f);
});

test('one shopper cannot read or change another', async () => {
  const o = await order('ada');
  await pay(o);
  for (const t of ['orders', 'order_lines', 'passes', 'notifications', 'baskets', 'returns'])
    assert.equal((await as(me('bola'), `select * from public.${t} ${t === 'notifications' ? `where url like '%${o.id}'` : ''}`)).length, 0, t);
  assert.equal((await as(me('bola'), 'select * from public.profiles')).length, 1);
  assert.equal((await as(me('bola'), `update public.profiles set name = 'x' where id = $1 returning id`, [id.ada])).length, 0);
  await no(as(me('bola'), 'select public.ask_return($1, $2, 1, $3)', [o.id, 'bread', 'spoilt']), 'PT404');
  await no(as(me('bola'), 'insert into public.price_watches (user_id, product_id, below) values ($1, $2, 1)', [id.ada, 'bread']), DENIED);
});

test('shoppers cannot give themselves money, status or a job', async () => {
  const o = await order('ada');
  await no(as(me('ada'), `update public.orders set status = 'paid' where id = $1`, [o.id]), DENIED);
  await no(as(me('ada'), `insert into public.passes (order_id, token, code, expires_at) values ($1, 'x', 'ABCDEF', now())`, [o.id]), DENIED);
  await no(as(me('ada'), `insert into public.staff (user_id, store_id, role) values ($1, 'ketu', 'manager')`, [id.ada]), DENIED);
  await no(as(me('ada'), `update public.profiles set id = $1`, [id.bola]), DENIED);
  await no(as(me('ada'), `update public.notifications set title = 'x'`), DENIED);
  await no(as(me('ada'), `select public.payment_confirmed('e', $1, 1, 'NGN')`, [o.id]), DENIED);
  for (const f of ['staff_queue()', `staff_check('ABCDEF')`, `staff_stock('bread', 'none')`, 'manager_today()']) await no(as(me('ada'), `select public.${f}`), 'PT403');
});

test('an unconfirmed email can do nothing', async () => {
  await no(order('newbie'), 'PT401');
  await no(as(me('newbie'), `insert into public.price_watches (product_id, below) values ('bread', 100)`), DENIED);
  assert.equal((await db.query('select 1 from public.profiles where id = $1', [id.newbie])).rowCount, 0, 'no profile is made');
  await no(check(me('newbie'), 'ABCDEF'), 'PT401');
});

test('the server sets the price and refuses bad baskets', async () => {
  const o = await order('ada');
  assert.equal(o.total, 1500 * 2 + 17200);
  const key = randomUUID();
  const place = (lines: unknown, k = randomUUID()) => as(me('bola'), 'select r.* from jsonb_to_record(public.place_order($1, $2, $3, $4, $5)) r(id uuid, total int)', [k, 'ketu', 'aisle', 'swap', JSON.stringify(lines)]);
  const [a] = await place([{ id: 'bread', qty: 1, price: 1 }], key);
  const [b] = await place([{ id: 'bread', qty: 1 }], key);
  assert.equal(a.total, 1500);
  assert.equal(a.id, b.id, 'a double tap makes one order');
  for (const bad of [[], [{ id: 'bread', qty: 0 }], [{ id: 'bread', qty: -3 }], [{ id: 'bread', qty: 1.5 }], [{ id: 'bread', qty: 100 }], [{ id: 'bread', qty: '2' }],
    [{ id: 'bread', qty: 1 }, { id: 'bread', qty: 1 }], { id: 'bread' }, null, ['bread'], [{ id: 'bread' }]]) await no(place(bad), 'PT400');
  await no(place([{ id: `x' or 1=1 --`, qty: 1 }]), 'PT409');
});

test('a payment must match, and counts once', async () => {
  const o = await order('ada');
  assert.equal(await pay(o, randomUUID(), 100), 'refused');
  assert.equal(await pay(o, randomUUID(), o.total * 100, 'USD'), 'refused');
  assert.equal(await passOf('ada', o.id), undefined, 'no pass before the money');
  const event = randomUUID();
  assert.equal(await pay(o, event), 'paid');
  assert.equal(await pay(o, event), 'seen');
  const before = await wallet('ada');
  assert.equal(await pay(o), 'to wallet', 'a second card payment for a paid order is kept, not lost');
  assert.equal(await wallet('ada'), before + o.total);
});

test('a pass opens the right door once', async () => {
  const o = await order('ada', 'aisle');
  await pay(o);
  const p = await passOf('ada', o.id);
  assert.equal((await check(me('faraway'), p.token)).result, 'other store');
  assert.equal((await check(me('faraway'), p.token)).lines, undefined, 'another store learns nothing');
  const both = await Promise.allSettled([check(me('door'), p.token)]);
  assert.equal((both[0] as any).value.result, 'ok');
  assert.equal((await check(me('door'), p.token)).result, 'used');
  assert.equal((await check(me('door'), p.code.toLowerCase())).result, 'used');
  assert.equal((await check(me('door'), `' or true --`)).result, 'unknown');
  const late = await order('ada', 'aisle');
  await pay(late);
  await db.query(`update public.passes set expires_at = now() - interval '1 minute' where order_id = $1`, [late.id]);
  assert.equal((await check(me('door'), (await passOf('ada', late.id)).code)).result, 'expired');
});

test('two doors scanning at the same moment: one says yes', async () => {
  const o = await order('bola', 'aisle');
  await pay(o);
  const p = await passOf('bola', o.id);
  const other = new pg.Client(url.replace(/\/[^/]*$/, `/${name}`));
  await other.connect();
  const run = async (c: pg.Client, w: string) => {
    await c.query('begin');
    await c.query('select app.enter($1)', [token[w]]);
    const r = await c.query('select public.staff_check($1) r', [p.token]);
    await new Promise((f) => setTimeout(f, 60));
    await c.query('commit');
    return r.rows[0].r.result;
  };
  const got = await Promise.all([run(db, 'door'), run(other, 'packer')]);
  await other.end();
  assert.deepEqual(got.sort(), ['ok', 'used']);
});

test('packing: one packer, fair swaps, money back, then the door', async () => {
  const o = await order('ada');
  await pay(o);
  const q = (await as(me('packer'), 'select public.staff_queue() q'))[0].q.find((x: any) => x.id === o.id);
  assert.equal(q.who, 'ada', 'first name only');
  assert.ok(!JSON.stringify(q).includes('Surname') && !JSON.stringify(q).includes('@'));
  assert.equal((await as(me('packer'), 'select public.staff_start($1) r', [o.id]))[0].r, true);
  assert.equal((await as(me('packer2'), 'select public.staff_start($1) r', [o.id]))[0].r, false);
  const line = (w: string, p: string, s: string, x: string | null = null) => as(me(w), 'select public.staff_line($1, $2, $3, $4)', [o.id, p, s, x]);
  await no(line('packer2', 'bread', 'packed'), 'PT404');
  await no(line('packer', 'rice10', 'swapped', 'soap'), 'PT409');
  await line('packer', 'bread', 'missing');
  await no(as(me('packer'), 'select public.staff_ready($1, 1)', [o.id]), 'PT409');
  await line('packer', 'rice10', 'swapped', 'rice5');
  const p = await passOf('ada', o.id);
  assert.equal((await check(me('door'), p.code)).result, 'not ready');
  assert.equal((await as(me('packer'), 'select public.staff_ready($1, 2) r', [o.id]))[0].r, 3000 + (17200 - 8900));
  const out = await check(me('door'), p.code);
  assert.deepEqual([out.result, out.bags, out.lines], ['ok', 2, [{ id: 'rice5', qty: 1 }]]);
  await no(as(me('ada'), 'select public.ask_return($1, $2, 1, $3)', [o.id, 'bread', 'spoilt']), 'PT404');
  await as(me('ada'), 'select public.ask_return($1, $2, 1, $3)', [o.id, 'rice10', 'spoilt']);
  await no(as(me('ada'), 'select public.ask_return($1, $2, 1, $3)', [o.id, 'rice10', 'spoilt']), 'PT409');
});

test('manager tools need the role and the second step', async () => {
  await no(as(me('packer'), 'select public.second_begin($1)', ['x']), 'PT403');
  await no(as(me('boss'), 'select public.manager_today()'), 'PT403');
  const set = (who: Who, mail: string, role = 'door') => as(who, 'select public.manager_set_staff($1, $2, true)', [mail, role]);
  await no(set(me('boss'), 'bola@test.ng'), 'PT403');
  const call = async (q: string, ...a: unknown[]) => (await as(me('boss'), `select public.${q} r`, a))[0].r;
  assert.equal(await call('second_begin($1)', 'key one'), false);
  assert.equal(await call('second_key()'), 'key one');
  assert.equal(await call('second_done($1)', 100), true);
  assert.equal(await call('second_done($1)', 100), false, 'a code works once');
  assert.equal(await call('second_begin($1)', 'key of a thief'), true, 'a ready key cannot be replaced');
  assert.equal(await call('second_key()'), 'key one');
  const elsewhere = randomUUID();
  await db.query('insert into neon_auth.session (token, "userId") values ($1, $2)', [elsewhere, id.boss]);
  await no(as({ role: 'bokku_user', token: elsewhere }, 'select public.manager_today()'), 'PT403');
  const [{ t }] = await as(me('boss'), 'select public.manager_today() t');
  assert.ok(t.sales > 0 && t.stopped > 0 && t.returns.length === 1);
  await no(set(me('boss'), 'boss@test.ng', 'packer'), 'PT409');
  await no(set(me('boss'), 'faraway@test.ng'), 'PT409');
  await no(set(me('boss'), 'bola@test.ng', 'owner'), '23514');
  await set(me('boss'), 'bola@test.ng');
  const was = await wallet('ada');
  await as(me('boss'), 'select public.manager_refund($1)', [t.returns[0].id]);
  assert.equal(await wallet('ada'), was + t.returns[0].amount, 'the refund lands in the wallet');
  assert.ok(t.returns[0].amount > 0);
  await no(as(me('boss'), 'select public.manager_refund($1)', [t.returns[0].id]), 'PT404');
});

test('guessing pass codes is slowed down', async () => {
  let stopped = false;
  for (let i = 0; i < 70 && !stopped; i++) await check(me('packer2'), 'ABCDEF').catch((e) => { assert.equal(e.code, 'PT429'); stopped = true; });
  assert.ok(stopped);
});

test('automations: welcome, left basket, price drop, back in stock', async () => {
  const kinds = async (n: string) => (await as(me(n), 'select kind, title from public.notifications order by id')).map((r) => r.title);
  assert.ok((await kinds('ada')).includes('Welcome to Bokku Mart'));
  assert.ok(!(await kinds('newbie')).includes('Welcome to Bokku Mart'), 'not before the email is confirmed');

  await as(me('bola'), `select public.save_basket('ketu', '[{"id":"bread","qty":1}]')`);
  await db.query(`create or replace function app.day_time() returns boolean language sql stable set search_path = '' as 'select true'`);
  await db.query('select app.run_reminders()');
  assert.ok(!(await kinds('bola')).includes('You left something in your basket'), 'not straight away');
  await db.query(`update public.baskets set updated_at = now() - interval '2 hours'`);
  await db.query('select app.run_reminders(); select app.run_reminders()');
  assert.equal((await kinds('bola')).filter((t) => t.startsWith('You left')).length, 1, 'once, not twice');

  await as(me('ada'), `insert into public.price_watches (product_id, below) values ('sugar', 900)`);
  await as(me('door'), `select public.staff_stock('tea', 'none')`);
  await as(me('ada'), `insert into public.stock_watches (store_id, product_id) values ('ketu', 'tea')`);
  await no(order('ada', 'aisle', [{ id: 'tea', qty: 1 }]), 'PT409');
  await as(me('door'), `select public.staff_stock('tea', 'plenty')`);
  await db.query(`update public.products set price = 890 where id = 'sugar'`);
  const all = await kinds('ada');
  assert.ok(all.includes('Black tea is back') && all.includes('White sugar is now ₦890'), all.join());
});

test('push tokens are checked and never listed', async () => {
  await no(as(me('ada'), `select public.save_push_token('javascript:alert(1)', 'shopper')`), '23514');
  await as(me('ada'), `select public.save_push_token('ExponentPushToken[abcdefghij1234567890]', 'shopper')`);
  await no(as(me('ada'), 'select * from public.push_tokens'), DENIED);
  const rows = await as(server, 'select * from public.take_pushes(100)');
  assert.ok(rows.length > 0 && rows.every((r) => r.token.startsWith('ExponentPushToken')));
  assert.equal((await as(server, 'select * from public.take_pushes(100)')).length, 0, 'each message goes once');
});

test('wallet: only the server adds money, and only what was paid', async () => {
  assert.equal(await wallet('bola'), 0);
  for (const q of ['select * from app.wallet_moves', 'select * from app.topups', 'select * from app.points_moves',
    `insert into app.wallet_moves (user_id, amount, kind, ref, note) values ('${id.bola}', 1000000, 'topup', 'x', 'x')`,
    `select app.move_money('${id.bola}', 100000, 'topup', 'free', 'x')`, `select app.give_points('${id.bola}', 9999, 'task', 'free', 'x')`,
    `select public.topup_confirmed('e', gen_random_uuid(), 100, 'NGN')`]) await no(as(me('bola'), q), DENIED);
  await no(as(anon, 'select public.my_rewards()'), DENIED);
  for (const n of [0, 499, 100001, -5000]) await no(as(me('bola'), 'select public.topup_start($1)', [n]), 'PT400');
  const [{ t }] = await as(me('bola'), 'select public.topup_start(5000) t');
  const up = async (e: string, kobo: number, cur = 'NGN') => (await as(server, 'select public.topup_confirmed($1, $2, $3, $4) r', [e, t, kobo, cur]))[0].r;
  assert.equal(await up(randomUUID(), 499900), 'refused');
  assert.equal(await up(randomUUID(), 500000, 'USD'), 'refused');
  assert.equal(await wallet('bola'), 0);
  const e = randomUUID();
  assert.equal(await up(e, 500000), 'paid');
  assert.equal(await up(e, 500000), 'seen');
  assert.equal(await up(randomUUID(), 500000), 'refused', 'one top up pays once');
  assert.equal(await wallet('bola'), 5000);
  await no(as(me('ada'), 'select public.topup_to_pay($1)', [t]), 'PT404');
});

test('paying from the wallet: exact, once, and never below zero', async () => {
  const o = await order('bola', 'aisle', [{ id: 'bread', qty: 1 }]);
  await no(as(me('ada'), 'select public.pay_with_wallet($1)', [o.id]), 'PT404');
  const had = await points('bola');
  await as(me('bola'), 'select public.pay_with_wallet($1)', [o.id]);
  assert.equal(await wallet('bola'), 3500);
  assert.ok(await passOf('bola', o.id), 'a pass is made');
  await no(as(me('bola'), 'select public.pay_with_wallet($1)', [o.id]), 'PT409');
  assert.equal(await points('bola'), had + 15, 'one point per ₦100');
  assert.ok((await as(me('bola'), 'select public.my_rewards() r'))[0].r.pointsLog.some((m: any) => m.kind === 'welcome'), 'the welcome gift is there');
  // Two phones spend the same ₦3,500 at the same moment.
  const a = await order('bola', 'aisle', [{ id: 'bread', qty: 2 }]);
  const b = await order('bola', 'aisle', [{ id: 'bread', qty: 2 }]);
  const two = [new pg.Client(url.replace(/\/[^/]*$/, `/${name}`)), new pg.Client(url.replace(/\/[^/]*$/, `/${name}`))];
  await Promise.all(two.map((c) => c.connect()));
  const tries = await Promise.allSettled(two.map(async (c, i) => {
    await c.query('begin');
    try {
      await c.query('select app.enter($1)', [token.bola]);
      await c.query('set local role bokku_user');
      await c.query('select public.pay_with_wallet($1)', [[a, b][i].id]);
      await c.query('commit');
    } catch (err) { await c.query('rollback'); throw err; }
  }));
  await Promise.all(two.map((c) => c.end()));
  assert.deepEqual(tries.map((x) => x.status).sort(), ['fulfilled', 'rejected']);
  assert.equal(await wallet('bola'), 500);
});

test('tasks pay out once a week, and only when done', async () => {
  const tasks = (await as(me('bola'), 'select public.my_rewards() r'))[0].r.tasks;
  assert.equal(tasks.find((t: any) => t.id === 'twice').progress, 2, 'capped at the goal');
  await no(as(me('bola'), `select public.claim_task('big')`), 'PT409');
  await no(as(me('bola'), `select public.claim_task('nope')`), 'PT404');
  const p = await points('bola');
  assert.equal((await as(me('bola'), `select public.claim_task('twice') r`))[0].r, 60);
  await no(as(me('bola'), `select public.claim_task('twice')`), 'PT409');
  assert.equal(await points('bola'), p + 60);
  await no(as(me('bola'), `select public.claim_task('packed')`), 'PT409');
});

test('points turn into wallet money in steps of 500', async () => {
  await no(as(me('bola'), 'select public.redeem_points(1)'), 'PT409');
  for (const n of [0, -1, 101]) await no(as(me('bola'), 'select public.redeem_points($1)', [n]), 'PT400');
  await db.query(`insert into app.points_moves (user_id, amount, kind, ref, note) values ($1, 1000, 'task', 'test gift', 'x')`, [id.bola]);
  const [m, p] = [await wallet('bola'), await points('bola')];
  assert.equal((await as(me('bola'), 'select public.redeem_points(2) r'))[0].r, 1000);
  assert.equal(await wallet('bola'), m + 1000);
  assert.equal(await points('bola'), p - 1000);
});

test('the daily game: answers stay hidden, the score is the server\'s, one play a day', async () => {
  const g = (await as(me('bola'), 'select public.game_today() r'))[0].r;
  assert.equal(g.rounds.length, 5);
  assert.equal(g.answers, null, 'no answers before playing');
  const prices = Object.fromEntries((await db.query('select id, price from public.products')).rows.map((r) => [r.id, r.price]));
  for (const [a, b] of g.rounds) assert.notEqual(prices[a], prices[b]);
  const right = g.rounds.map(([a, b]: string[]) => (prices[a] < prices[b] ? a : b));
  await no(as(me('bola'), 'select public.game_play($1)', [JSON.stringify(right.slice(0, 4))]), 'PT400');
  await no(as(me('bola'), 'select public.game_play($1)', ['"x"']), 'PT400');
  const p = await points('bola');
  const r = (await as(me('bola'), 'select public.game_play($1) r', [JSON.stringify(right)]))[0].r;
  assert.deepEqual([r.score, r.points], [5, 30]);
  await no(as(me('bola'), 'select public.game_play($1)', [JSON.stringify(right)]), 'PT409');
  assert.equal(await points('bola'), p + 30);
  const mine = (await as(me('bola'), 'select public.my_rewards() r'))[0].r;
  assert.deepEqual([mine.playedToday, mine.streak], [true, 1]);
  const wrong = g.rounds.map(([a, b]: string[]) => (prices[a] < prices[b] ? b : a));
  assert.equal((await as(me('packer'), 'select public.game_play($1) r', [JSON.stringify(wrong)]))[0].r.points, 0);
});

test('managers change prices within limits, and price alerts fire', async () => {
  await no(as(me('packer'), `select public.manager_set_price('sugar', 900)`), 'PT403');
  const [{ price }] = (await db.query(`select price from public.products where id = 'sugar'`)).rows;
  await as(me('bola'), `select public.watch_price('sugar', $1)`, [price - 100]);
  for (const n of [price * 2 + 1, Math.floor(price / 2) - 1, 0]) await no(as(me('boss'), 'select public.manager_set_price($1, $2)', ['sugar', n]), 'PT400');
  await as(me('boss'), 'select public.manager_set_price($1, $2)', ['sugar', price - 200]);
  const said = (await as(me('bola'), 'select public.my_messages(false) r'))[0].r.map((m: any) => m.title);
  assert.ok(said.some((t: string) => t.startsWith('Granulated sugar') || /sugar/i.test(t)), said.join(', '));
  assert.equal((await db.query(`select count(*)::int n from app.audit where action = 'price changed'`)).rows[0].n, 1);
});

test('sign in tokens: made up, ended, blocked and signed out ones are nobody', async () => {
  const who = async (t: string | null) => (await db.query('select app.enter($1) r', [t])).rows[0].r;
  assert.equal((await who(token.bola)).email, 'bola@test.ng');
  for (const bad of [null, '', 'x', randomUUID(), `' or true --`, `${token.bola}x`]) assert.equal(await who(bad), null);
  await as(me('bola'), 'select public.sign_out()');
  assert.equal(await who(token.bola), null);
  await db.query(`update neon_auth.session set "expiresAt" = now() - interval '1 second' where token = $1`, [token.door]);
  assert.equal(await who(token.door), null);
  await db.query(`update neon_auth."user" set banned = true where id = $1`, [id.packer]);
  assert.equal(await who(token.packer), null);
  await no(as(me('packer'), 'select public.staff_queue()'), 'PT401');
});

test('deleting an account removes the person and keeps the books', async () => {
  const before = (await db.query('select count(*)::int n from public.orders')).rows[0].n;
  await no(as(me('ada'), 'select public.delete_my_account()'), 'PT409');
  await db.query(`update public.orders set status = 'done' where status in ('paid', 'packing', 'ready')`);
  await no(as(me('ada'), 'select public.delete_my_account()'), /in your wallet/);
  await db.query(`insert into app.wallet_moves (user_id, amount, kind, ref, note) values ($1, -app.balance($1), 'spend', 'test spend', 'x')`, [id.ada]);
  await as(me('ada'), 'select public.delete_my_account()');
  assert.equal((await db.query('select 1 from public.profiles where id = $1', [id.ada])).rowCount, 0);
  assert.equal((await db.query('select count(*)::int n from public.orders')).rows[0].n, before);
  assert.equal((await db.query('select 1 from neon_auth."user" where id = $1', [id.ada])).rowCount, 0);
});
