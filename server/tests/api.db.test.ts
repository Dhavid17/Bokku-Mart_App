// Attacks the server over HTTP, the way someone with the address and a normal account would.
import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import test, { after, before } from 'node:test';

import { codeAt } from '../api/second.ts';
import { local } from './local.ts';

const PASS = 'plantain4dodo';
const KEY = 'a key made up for this test';
let s: Awaited<ReturnType<typeof local>>;
let practice: typeof s;
let ada: string; let bola: string; let boss: string;
let ipn = 1;

type Got = { status: number; body: any; headers: Headers };
async function post(path: string, body: unknown = {}, token?: string, headers: Record<string, string> = {}, on = s): Promise<Got> {
  const r = await fetch(on.url + path, {
    method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body),
    headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.0.0.${ipn}`, ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers },
  });
  return { status: r.status, body: await r.json(), headers: r.headers };
}
async function join(n: string, on = s): Promise<string> {
  const email = `${n}@test.ng`;
  assert.deepEqual((await post('/account/up', { email, password: PASS, name: `${n} Surname` }, undefined, {}, on)).body, { ok: true });
  const r = await post('/account/confirm', { email, code: on.codes.get(`verify:${email}`) }, undefined, {}, on);
  assert.equal(r.status, 200);
  assert.equal(r.body.user.email, email);
  return r.body.token;
}
const lines = [{ id: 'bread', qty: 2, price: 1 }];
const place = (token: string, mode = 'aisle', on = s) => post('/ask/place_order', { p_key: randomUUID(), p_store: 'ketu', p_mode: mode, p_if_missing: 'swap', p_lines: lines }, token, {}, on);
const hook = (o: { id: string; total: number }, id = Math.floor(Math.random() * 1e9), kobo = o.total * 100) => {
  const body = JSON.stringify({ event: 'charge.success', data: { id, status: 'success', amount: kobo, currency: 'NGN', metadata: { order: o.id } } });
  return { body, sig: { 'x-paystack-signature': createHmac('sha512', KEY).update(body).digest('hex') } };
};

before(async () => {
  s = await local({ paystack: KEY, origins: ['https://shop.example'] });
  practice = await local({ practice: true });
  ada = await join('ada'); bola = await join('bola'); boss = await join('boss');
  await s.pool.query(`insert into public.staff (user_id, store_id, role) select id, 'ketu', 'manager' from neon_auth."user" where email = 'boss@test.ng'`);
});
after(async () => { await s?.close(); await practice?.close(); });

test('accounts: weak passwords, wrong codes and guesses', async () => {
  for (const password of ['short1', 'onlylettershere', 'a1'.repeat(40), 5, null]) assert.equal((await post('/account/up', { email: 'weak@test.ng', password })).status, 400);
  await post('/account/up', { email: 'late@test.ng', password: PASS });
  assert.deepEqual((await post('/account/in', { email: 'late@test.ng', password: PASS })).body, { confirm: true }, 'no token before the email is confirmed');
  assert.equal((await post('/account/confirm', { email: 'late@test.ng', code: 'abcdef' })).status, 400);
  const wrong = await post('/account/in', { email: 'ada@test.ng', password: 'wrongword11' });
  const nobody = await post('/account/in', { email: 'nobody@test.ng', password: 'wrongword11' });
  assert.deepEqual([wrong.status, wrong.body], [nobody.status, nobody.body], 'the answer never tells who has an account');
  assert.deepEqual((await post('/account/forgot', { email: 'ada@test.ng' })).body, (await post('/account/forgot', { email: 'nobody@test.ng' })).body);
  assert.deepEqual((await post('/account/up', { email: 'ada@test.ng', password: PASS })).body, { ok: true });
});

test('forgotten password: a new one works and ends every old session', async () => {
  const old = await join('femi');
  await post('/account/forgot', { email: 'femi@test.ng' });
  const r = await post('/account/reset', { email: 'femi@test.ng', code: s.codes.get('reset:femi@test.ng'), password: 'eforiro22' + 'x' });
  assert.equal(r.status, 200);
  assert.ok(r.body.token);
  assert.equal((await post('/ask/my_orders', {}, old)).status, 401);
  assert.equal((await post('/ask/my_orders', {}, r.body.token)).status, 200);
});

test('password guessing is slowed down', async () => {
  ipn = 77;
  let got = 0;
  for (let i = 0; i < 12; i++) got = (await post('/account/in', { email: 'bola@test.ng', password: `guess${i}guess` })).status;
  assert.equal(got, 429);
  ipn = 1;
  assert.equal((await post('/account/in', { email: 'bola@test.ng', password: PASS })).status, 200, 'the real person elsewhere still gets in');
});

test('without signing in: shelves only', async () => {
  const shelf = await post('/ask/shelves', { p_store: 'ketu' });
  assert.ok(shelf.body.prices.length > 30);
  assert.equal(shelf.body.practice, false);
  for (const f of ['my_orders', 'my_messages', 'my_job', 'staff_queue', 'manager_today', 'delete_my_account', 'place_order']) assert.ok([400, 401].includes((await post(`/ask/${f}`)).status), f);
  assert.equal((await post('/ask/my_orders', {}, randomUUID())).status, 401);
  assert.equal((await post('/ask/my_orders', {}, undefined, { authorization: `Bearer ' or true --` })).status, 401);
  assert.equal((await post('/account/me', {}, randomUUID())).status, 401);
});

test('server only functions and made up names do not exist', async () => {
  for (const f of ['payment_confirmed', 'hit_limit', 'take_pushes', 'drop_push_tokens', 'second_key', 'second_done', 'order_to_pay', 'constructor', '__proto__', 'toString', 'my_orders()%3b', 'x'])
    assert.equal((await post(`/ask/${f}`, {}, ada)).status, 404, f);
  for (const p of ['/', '/clock', '/ask', '/account/delete', '/pay/x', '/ask/my_orders/x']) assert.equal((await post(p, {}, ada)).status, 404, p);
  assert.equal((await fetch(s.url)).status, 405);
});

test('orders: the server sets the price and nobody sees another person', async () => {
  const o = (await place(ada)).body;
  assert.equal(o.total, 3000);
  assert.equal((await post('/ask/my_orders', {}, ada)).body.at(-1).id, o.id);
  assert.deepEqual((await post('/ask/my_orders', {}, bola)).body, []);
  assert.equal((await post('/pay', { order: o.id }, bola)).status, 404);
  assert.equal((await post('/pay', { order: `' or 1=1` }, bola)).status, 400);
  assert.equal((await post('/pay', { order: o.id })).status, 401);
  for (const bad of [{ p_lines: 'x' }, { p_key: 'x' }, { p_store: { a: 1 } }, { p_mode: 'free' }])
    assert.ok([400, 409].includes((await post('/ask/place_order', { p_key: randomUUID(), p_store: 'ketu', p_mode: 'aisle', p_if_missing: 'swap', p_lines: lines, ...bad }, ada)).status), JSON.stringify(bad));
});

test('webhook: forged calls fail, the signed one makes one pass', async () => {
  const o = (await place(ada)).body;
  const { body, sig } = hook(o);
  assert.equal((await post('/paystack', body)).status, 401);
  assert.equal((await post('/paystack', body, undefined, { 'x-paystack-signature': 'a'.repeat(128) })).status, 401);
  assert.equal((await post('/paystack', body.replace('300000', '100'), undefined, sig)).status, 401);
  const cheap = hook(o, 1, 100);
  assert.equal((await post('/paystack', cheap.body, undefined, cheap.sig)).status, 200);
  const pass = async () => (await post('/ask/my_orders', {}, ada)).body.find((x: any) => x.id === o.id).token;
  assert.equal(await pass(), null, 'the wrong amount buys nothing');
  for (let i = 0; i < 2; i++) assert.equal((await post('/paystack', body, undefined, sig)).status, 200);
  assert.match(await pass(), /^[0-9a-f]{32}$/);
  assert.equal((await post('/pay', { order: o.id }, ada)).status, 409);
});

test('practice payment works only on a server with no Paystack key', async () => {
  const t = await join('tolu', practice);
  assert.equal((await post('/ask/shelves', { p_store: 'ketu' }, undefined, {}, practice)).body.practice, true);
  const o = (await place(t, 'aisle', practice)).body;
  assert.deepEqual((await post('/pay', { order: o.id }, t, {}, practice)).body, { paid: true });
  assert.equal((await post('/pay', { order: o.id }, t, {}, practice)).status, 409);
  const { body } = hook(o);
  assert.equal((await post('/paystack', body, undefined, { 'x-paystack-signature': createHmac('sha512', '').update(body).digest('hex') }, practice)).status, 401, 'no key never means open');
});

test('wallet: practice top up, pay from it, and a signed webhook for a top up', async () => {
  const t = await join('kemi', practice);
  for (const amount of ['5000', 499, 5000.5, null]) assert.equal((await post('/wallet/topup', { amount }, t, {}, practice)).status, 400, String(amount));
  assert.equal((await post('/wallet/topup', { amount: 5000 }, undefined, {}, practice)).status, 401);
  const up = await post('/wallet/topup', { amount: 5000 }, t, {}, practice);
  assert.equal(up.body.paid, true);
  const o = (await place(t, 'aisle', practice)).body;
  assert.equal((await post('/ask/pay_with_wallet', { p_order: o.id }, t, {}, practice)).status, 200);
  const r = (await post('/ask/my_rewards', {}, t, {}, practice)).body;
  assert.equal(r.balance, 2000);
  assert.equal(r.points, 130);
  assert.equal((await post('/ask/topup_confirmed', {}, t, {}, practice)).status, 404, 'the server only call has no door');
  // A real card top up, told by Paystack.
  const [{ id: who }] = (await s.pool.query(`select id from neon_auth."user" where email = 'ada@test.ng'`)).rows;
  const [{ id: topup }] = (await s.pool.query('insert into app.topups (user_id, amount) values ($1, 2500) returning id', [who])).rows;
  const body = JSON.stringify({ event: 'charge.success', data: { id: 77, status: 'success', amount: 250000, currency: 'NGN', metadata: { topup } } });
  const sig = { 'x-paystack-signature': createHmac('sha512', KEY).update(body).digest('hex') };
  assert.equal((await post('/paystack', body.replace('250000', '2500000'), undefined, sig)).status, 401);
  const before = (await post('/ask/my_rewards', {}, ada)).body.balance;
  for (let i = 0; i < 2; i++) assert.equal((await post('/paystack', body, undefined, sig)).status, 200);
  assert.equal((await post('/ask/my_rewards', {}, ada)).body.balance, before + 2500);
});

test('the game and tasks over the wire', async () => {
  const g = (await post('/ask/game_today', {}, ada)).body;
  assert.equal(g.rounds.length, 5);
  const r = await post('/ask/game_play', { p_picks: g.rounds.map((x: string[]) => x[0]) }, ada);
  assert.equal(r.status, 200);
  assert.equal(r.body.answers.length, 5);
  assert.equal((await post('/ask/game_play', { p_picks: g.rounds.map((x: string[]) => x[0]) }, ada)).status, 409);
  assert.equal((await post('/ask/claim_task', { p_task: 'big' }, ada)).status, 409);
  assert.equal((await post('/ask/redeem_points', { p_blocks: 1000 }, ada)).status, 400);
});

test('staff doors are closed to shoppers, and a pass opens once', async () => {
  for (const f of ['staff_queue', 'manager_today']) assert.equal((await post(`/ask/${f}`, {}, ada)).status, 403);
  assert.equal((await post('/ask/my_job', {}, ada)).body, null);
  const o = (await place(ada)).body;
  const { body, sig } = hook(o);
  await post('/paystack', body, undefined, sig);
  const token = (await post('/ask/my_orders', {}, ada)).body.find((x: any) => x.id === o.id).token;
  assert.equal((await post('/ask/staff_check', { p_pass: token }, bola)).status, 403);
  assert.equal((await post('/ask/staff_check', { p_pass: token }, boss)).body.result, 'ok');
  assert.equal((await post('/ask/staff_check', { p_pass: token }, boss)).body.result, 'used');
});

test('manager tools open only with a fresh code from the authenticator app', async () => {
  assert.equal((await post('/ask/manager_today', {}, boss)).status, 403);
  assert.equal((await post('/second/begin', {}, ada)).status, 403);
  const { secret } = (await post('/second/begin', {}, boss)).body;
  const kept = (await s.pool.query('select secret from app.second_keys')).rows[0].secret;
  assert.ok(!kept.includes(secret), 'the key is stored scrambled');
  const now = Math.floor(Date.now() / 30_000);
  assert.equal((await post('/second/check', { code: codeAt(secret, now - 5) }, boss)).status, 400);
  const code = codeAt(secret, now);
  assert.equal((await post('/second/check', { code }, boss)).status, 200);
  assert.equal((await post('/second/check', { code }, boss)).status, 400, 'the same code twice');
  assert.equal((await post('/ask/manager_today', {}, boss)).status, 200);
  assert.deepEqual((await post('/second/begin', {}, boss)).body, { ready: true }, 'the key is never shown again');
  const again = (await post('/account/in', { email: 'boss@test.ng', password: PASS })).body.token;
  assert.equal((await post('/ask/manager_today', {}, again)).status, 403, 'each sign in needs its own code');
  let got = 0;
  for (let i = 0; i < 9; i++) got = (await post('/second/check', { code: '000000' }, again)).status;
  assert.equal(got, 429);
});

test('messages and alerts stay with their owner', async () => {
  const first = (await post('/ask/my_messages', { p_read: true }, bola)).body;
  assert.deepEqual(first.map((m: any) => m.title), ['Welcome to Bokku Mart']);
  assert.equal((await post('/ask/my_messages', { p_read: false }, bola)).body[0].read, true);
  assert.ok((await post('/ask/my_messages', { p_read: false }, ada)).body.some((m: any) => !m.read), 'reading mine does not touch hers');
  assert.equal((await post('/ask/watch_price', { p_product: 'sugar', p_below: 900 }, bola)).status, 200);
  assert.equal((await post('/ask/watch_stock', { p_store: 'ketu', p_product: 'tea', p_on: true }, bola)).status, 200);
  assert.equal((await post('/ask/say_offers', { p_on: false }, bola)).status, 200);
  assert.deepEqual((await s.pool.query('select count(*)::int n from public.profiles where not say_offers')).rows, [{ n: 1 }]);
});

test('odd requests get short answers and other websites get none', async () => {
  for (const bad of ['{', '[]', 'null', '"x"']) assert.equal((await post('/ask/shelves', bad)).status, 400);
  assert.equal((await post('/ask/shelves', { p_store: 'x'.repeat(70_000) })).status, 413);
  const evil = await post('/ask/shelves', { p_store: 'ketu' }, undefined, { origin: 'https://evil.example' });
  assert.equal(evil.headers.get('access-control-allow-origin'), null);
  const good = await post('/ask/shelves', { p_store: 'ketu' }, undefined, { origin: 'https://shop.example' });
  assert.equal(good.headers.get('access-control-allow-origin'), 'https://shop.example');
  assert.equal(good.headers.get('x-content-type-options'), 'nosniff');
  const e = await post('/ask/staff_start', { p_order: 'x' }, boss);
  assert.deepEqual([e.status, e.body], [400, { message: 'That cannot be read.' }], 'no database words leak');
});

test('signing out and deleting end access at once', async () => {
  assert.equal((await post('/ask/sign_out', {}, boss)).status, 200);
  assert.equal((await post('/ask/staff_queue', {}, boss)).status, 401);
  assert.equal((await post('/ask/delete_my_account', {}, bola)).status, 200);
  assert.equal((await post('/ask/my_orders', {}, bola)).status, 401);
  assert.equal((await post('/account/in', { email: 'bola@test.ng', password: PASS })).status, 400);
});
