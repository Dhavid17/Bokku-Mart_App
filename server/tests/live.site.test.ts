// Uses and attacks the server that is really online, with real emails to throwaway inboxes. It deletes the accounts it makes.
// Set TEAM=yes to wait while someone adds the printed account to the staff table, which also tests the door and packing.
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import test, { after, before } from 'node:test';

const API = process.env.API_URL ?? assert.fail('API_URL is missing');
const ACCOUNTS = process.env.ACCOUNTS_URL;
const PASS = `Plantain4${randomUUID().slice(0, 8)}`;
const INBOX = 'https://api.mail.tm';

type Got = { status: number; body: any; headers: Headers };
async function post(path: string, body: unknown = {}, token?: string, headers: Record<string, string> = {}): Promise<Got> {
  const r = await fetch(API + path, { method: 'POST', body: typeof body === 'string' ? body : JSON.stringify(body), headers: { 'content-type': 'application/json', ...(token ? { authorization: `Bearer ${token}` } : {}), ...headers } });
  return { status: r.status, body: await r.json(), headers: r.headers };
}
type Box = { address: string; key: string; seen: Set<string> };
async function inbox(): Promise<Box> {
  const json = { 'content-type': 'application/json' };
  const domain = (await (await fetch(`${INBOX}/domains`)).json())['hydra:member'][0].domain;
  const address = `shop${randomUUID().slice(0, 10)}@${domain}`;
  const b = JSON.stringify({ address, password: PASS });
  assert.equal((await fetch(`${INBOX}/accounts`, { method: 'POST', headers: json, body: b })).status, 201);
  const key = (await (await fetch(`${INBOX}/token`, { method: 'POST', headers: json, body: b })).json()).token;
  return { address, key, seen: new Set() };
}
async function code(box: Box): Promise<string> {
  const headers = { authorization: `Bearer ${box.key}` };
  for (let i = 0; i < 40; i++) {
    const list = (await (await fetch(`${INBOX}/messages`, { headers })).json())['hydra:member'] ?? [];
    const m = list.find((x: any) => !box.seen.has(x.id));
    if (m) {
      box.seen.add(m.id);
      const full = await (await fetch(`${INBOX}/messages/${m.id}`, { headers })).json();
      console.log('email:', full.subject);
      const c = /(?<![\d#])(\d{6})(?!\d)/.exec(full.text || String(full.html).replace(/<style[\s\S]*?<\/style>|<[^>]+>/g, ' '))?.[1];
      if (c) return c;
    }
    await new Promise((f) => setTimeout(f, 3000));
  }
  return assert.fail('no email came');
}
let a: Box; let b: Box; let ada = ''; let bola = ''; let order: any;
const join = async (box: Box, name: string) => {
  assert.equal((await post('/account/up', { email: box.address, password: PASS, name })).status, 200);
  assert.deepEqual((await post('/account/in', { email: box.address, password: PASS })).body, { confirm: true }, 'no way in before the email is confirmed');
  let c = await code(box);
  let r = await post('/account/confirm', { email: box.address, code: c });
  // Signing in early sent a second code, and only the newest works.
  if (r.status !== 200) { c = await code(box); r = await post('/account/confirm', { email: box.address, code: c }); }
  assert.equal(r.status, 200, JSON.stringify(r.body));
  if (!r.body.signedIn) r = await post('/account/in', { email: box.address, password: PASS });
  assert.ok(r.body.token);
  return r.body.token as string;
};
const place = (token: string, mode: string) => post('/ask/place_order', { p_key: randomUUID(), p_store: 'ketu', p_mode: mode, p_if_missing: 'swap', p_lines: [{ id: 'bread', qty: 2, price: 1 }] }, token);

before(async () => { a = await inbox(); b = await inbox(); ada = await join(a, 'Ada Surname'); bola = await join(b, 'Bola Surname'); });
after(async () => { for (const t of [ada, bola]) if (t) await post('/ask/delete_my_account', {}, t); });

test('a stranger sees only the shelves', async () => {
  assert.ok((await post('/ask/shelves', { p_store: 'ketu' })).body.prices.length > 30);
  for (const f of ['my_orders', 'staff_queue', 'manager_today', 'delete_my_account']) assert.equal((await post(`/ask/${f}`)).status, 401, f);
  for (const f of ['payment_confirmed', 'hit_limit', 'second_key']) assert.equal((await post(`/ask/${f}`, {}, ada)).status, 404, f);
  assert.equal((await post('/clock', {}, undefined, { 'x-neon-trigger-invocation-id': randomUUID() })).status, 404, 'nobody outside can play the clock');
  assert.equal((await post('/paystack', '{}')).status, 401);
  assert.equal((await post('/ask/my_orders', {}, randomUUID())).status, 401);
});
test('a welcome message is waiting', async () => {
  assert.deepEqual((await post('/ask/my_messages', { p_read: true }, ada)).body.map((m: any) => m.title), ['Welcome to Bokku Mart']);
});
test('wallet, points, a task and the game', async () => {
  const r0 = (await post('/ask/my_rewards', {}, bola)).body;
  assert.deepEqual([r0.balance, r0.points, r0.level], [0, 100, 'Blue']);
  assert.equal((await post('/wallet/topup', { amount: 499 }, bola)).status, 400);
  assert.equal((await post('/wallet/topup', { amount: 3000 }, bola)).body.paid, true);
  const o = (await place(bola, 'aisle')).body;
  assert.equal((await post('/ask/pay_with_wallet', { p_order: o.id }, ada)).status, 404, 'not with someone else’s wallet');
  assert.equal((await post('/ask/pay_with_wallet', { p_order: o.id }, bola)).status, 200);
  const r1 = (await post('/ask/my_rewards', {}, bola)).body;
  assert.deepEqual([r1.balance, r1.points], [0, 130], 'the wallet paid exactly the order');
  assert.equal((await post('/ask/pay_with_wallet', { p_order: (await place(bola, 'aisle')).body.id }, bola)).status, 409, 'never below zero');
  assert.equal((await post('/ask/claim_task', { p_task: 'twice' }, bola)).status, 409);
  const g = (await post('/ask/game_today', {}, bola)).body;
  assert.equal(g.answers, null);
  const played = (await post('/ask/game_play', { p_picks: g.rounds.map((x: string[]) => x[0]) }, bola)).body;
  assert.equal(played.answers.length, 5);
  assert.equal((await post('/ask/my_rewards', {}, bola)).body.points, 130 + played.points);
});
test('order, pay and get a pass; nobody else sees it', async () => {
  order = (await place(ada, 'aisle')).body;
  assert.equal(order.total, 3000, 'the server sets the price');
  assert.equal((await post('/pay', { order: order.id }, bola)).status, 404);
  const paid = await post('/pay', { order: order.id }, ada);
  assert.deepEqual(paid.body, { paid: true });
  assert.equal((await post('/pay', { order: order.id }, ada)).status, 409);
  const mine = (await post('/ask/my_orders', {}, ada)).body;
  assert.match(mine[0].token, /^[0-9a-f]{32}$/);
  order = mine[0];
  assert.deepEqual((await post('/ask/my_orders', {}, bola)).body, []);
  assert.equal((await post('/ask/staff_check', { p_pass: order.token }, ada)).status, 403);
});
test('the door, packing and messages between two phones', { skip: process.env.TEAM !== 'yes' }, async () => {
  console.log('ADD TO STAFF:', b.address);
  let job = null;
  for (let i = 0; i < 100 && !job; i++) { job = (await post('/ask/my_job', {}, bola)).body; if (!job) await new Promise((f) => setTimeout(f, 5000)); }
  assert.ok(job, 'nobody added the account');
  assert.equal((await post('/ask/staff_check', { p_pass: order.code }, bola)).body.result, 'ok');
  assert.equal((await post('/ask/staff_check', { p_pass: order.token }, bola)).body.result, 'used');
  const o = (await place(ada, 'collect')).body;
  await post('/pay', { order: o.id }, ada);
  const q = (await post('/ask/staff_queue', {}, bola)).body.find((x: any) => x.id === o.id);
  assert.equal(q.who, 'Ada');
  assert.equal((await post('/ask/staff_start', { p_order: o.id }, bola)).body, true);
  assert.equal((await post('/ask/staff_line', { p_order: o.id, p_product: 'bread', p_state: 'packed' }, bola)).status, 200);
  assert.equal((await post('/ask/staff_ready', { p_order: o.id, p_bags: 1 }, bola)).body, 0);
  assert.equal((await post('/ask/my_messages', { p_read: false }, ada)).body[0].title, 'Your shopping is ready');
  assert.equal((await post('/ask/delete_my_account', {}, ada)).status, 409, 'not while bags are waiting');
  const bags = (await post('/ask/my_orders', {}, ada)).body.find((x: any) => x.id === o.id);
  assert.equal((await post('/ask/staff_check', { p_pass: bags.token }, bola)).body.result, 'ok');
  assert.equal((await post('/ask/manager_today', {}, bola)).status, 403, 'manager tools stay shut without the second step');
});
test('forgotten password by email', async () => {
  for (const m of [a]) m.seen = new Set((await (await fetch(`${INBOX}/messages`, { headers: { authorization: `Bearer ${m.key}` } })).json())['hydra:member'].map((x: any) => x.id));
  assert.equal((await post('/account/forgot', { email: a.address })).status, 200);
  const r = await post('/account/reset', { email: a.address, code: await code(a), password: `${PASS}9` });
  assert.equal(r.status, 200, JSON.stringify(r.body));
  assert.equal((await post('/ask/my_orders', {}, ada)).status, 401, 'the old phone is signed out');
  ada = r.body.token;
  assert.equal((await post('/ask/my_orders', {}, ada)).status, 200);
});
test('other websites and the accounts service itself are closed', async () => {
  assert.equal((await post('/ask/shelves', { p_store: 'ketu' }, undefined, { origin: 'https://evil.example' })).headers.get('access-control-allow-origin'), null);
  if (!ACCOUNTS) return;
  const r = await fetch(`${ACCOUNTS}/sign-in/email`, { method: 'POST', headers: { 'content-type': 'application/json', origin: 'https://evil.example' }, body: JSON.stringify({ email: b.address, password: PASS }) });
  assert.equal(r.status, 403);
});
test('signing out and deleting end access', async () => {
  await post('/ask/sign_out', {}, bola);
  assert.equal((await post('/ask/my_orders', {}, bola)).status, 401);
  bola = (await post('/account/in', { email: b.address, password: PASS })).body.token;
  for (const t of [ada, bola]) assert.equal((await post('/ask/delete_my_account', {}, t)).status, 200);
  ada = bola = '';
  assert.equal((await post('/account/in', { email: b.address, password: PASS })).status, 400);
});
test('password guessing is slowed down', async () => {
  let got = 0;
  for (let i = 0; i < 12; i++) got = (await post('/account/in', { email: 'nobody@example.com', password: `guess${i}guess` })).status;
  assert.equal(got, 429);
});
