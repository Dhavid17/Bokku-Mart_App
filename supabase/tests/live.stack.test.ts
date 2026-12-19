// Attacks a full running Supabase: real accounts, real emails, real API, storage and functions.
import assert from 'node:assert/strict';
import { createHmac, randomUUID } from 'node:crypto';
import test, { before } from 'node:test';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const env = (n: string) => process.env[n] ?? assert.fail(`${n} is missing`);
const url = env('API_URL');
const pub = env('PUBLIC_KEY');
const root = createClient(url, env('SERVICE_KEY'), { auth: { persistSession: false } });
const fresh = () => createClient(url, pub, { auth: { persistSession: false, autoRefreshToken: false } });
const PASS = 'plantain4dodo';
const stamp = Date.now().toString(36);

async function codeFor(mail: string): Promise<string> {
  for (let i = 0; i < 40; i++) {
    const list = await (await fetch(`http://127.0.0.1:54324/api/v1/search?query=${encodeURIComponent(`to:${mail}`)}`)).json();
    if (list.messages?.length) {
      const m = await (await fetch(`http://127.0.0.1:54324/api/v1/message/${list.messages[0].ID}`)).json();
      const c = /\b(\d{6})\b/.exec(m.Text || m.HTML)?.[1];
      if (c) return c;
    }
    await new Promise((f) => setTimeout(f, 500));
  }
  return assert.fail(`no email for ${mail}`);
}
async function join(n: string): Promise<{ c: SupabaseClient; id: string; mail: string }> {
  const mail = `${n}.${stamp}@example.com`;
  const c = fresh();
  const up = await c.auth.signUp({ email: mail, password: PASS, options: { data: { name: `${n} Surname` } } });
  assert.equal(up.error, null);
  assert.equal(up.data.session, null, 'no session before the email is confirmed');
  const { data, error } = await c.auth.verifyOtp({ email: mail, token: await codeFor(mail), type: 'signup' });
  assert.equal(error, null);
  return { c, id: data.user!.id, mail };
}
const call = (path: string, init: RequestInit = {}) => fetch(`${url}/functions/v1/${path}`, { method: 'POST', ...init });
const bearer = async (c: SupabaseClient) => ({ authorization: `Bearer ${(await c.auth.getSession()).data.session!.access_token}`, apikey: pub });

let ada: Awaited<ReturnType<typeof join>>;
let bola: Awaited<ReturnType<typeof join>>;
let door: Awaited<ReturnType<typeof join>>;
let order: { id: string; total: number };

before(async () => { ada = await join('ada'); bola = await join('bola'); door = await join('door'); });

test('weak passwords are refused and sign in waits for the email', async () => {
  const c = fresh();
  assert.ok((await c.auth.signUp({ email: `weak.${stamp}@example.com`, password: 'short1' })).error);
  assert.ok((await c.auth.signUp({ email: `weak.${stamp}@example.com`, password: 'onlylettershere' })).error);
  const mail = `late.${stamp}@example.com`;
  assert.equal((await c.auth.signUp({ email: mail, password: PASS })).error, null);
  assert.equal((await c.auth.signInWithPassword({ email: mail, password: PASS })).error?.code, 'email_not_confirmed');
  assert.ok((await c.auth.verifyOtp({ email: mail, token: '000000', type: 'signup' })).error);
});

test('a welcome message is waiting after confirming', async () => {
  const { data } = await ada.c.from('notifications').select('title');
  assert.deepEqual(data?.map((r) => r.title), ['Welcome to Bokku Mart']);
});

test('a stranger with the public key sees only the shelves', async () => {
  const c = fresh();
  assert.ok((await c.from('products').select('id')).data!.length > 30);
  for (const t of ['profiles', 'orders', 'passes', 'staff', 'notifications', 'push_tokens', 'returns', 'baskets'])
    assert.ok((await c.from(t).select('*')).error, t);
  for (const f of ['staff_queue', 'manager_today', 'delete_my_account']) assert.ok((await c.rpc(f)).error, f);
});

test('orders over the real API: server price, own rows only, staff doors closed', async () => {
  const { data, error } = await ada.c.rpc('place_order', { p_key: randomUUID(), p_store: 'ketu', p_mode: 'aisle', p_if_missing: 'swap', p_lines: [{ id: 'bread', qty: 2, price: 1 }] });
  assert.equal(error, null);
  order = data[0];
  assert.equal(order.total, 3000);
  assert.deepEqual((await bola.c.from('orders').select('*').eq('id', order.id)).data, []);
  assert.ok((await ada.c.from('orders').update({ status: 'paid' }).eq('id', order.id)).error);
  const r = await ada.c.rpc('staff_queue');
  assert.equal(r.status, 403);
  assert.equal(r.error?.message, 'This is for store staff.');
  assert.ok((await ada.c.rpc('payment_confirmed', { p_event: 'x', p_order: order.id, p_kobo: 300000, p_currency: 'NGN' })).error);
});

test('webhook: forged calls fail, the signed one makes a pass, a repeat does nothing', async () => {
  const body = JSON.stringify({ event: 'charge.success', data: { id: Date.now(), status: 'success', amount: 300000, currency: 'NGN', metadata: { order: order.id } } });
  const sig = createHmac('sha512', env('PAYSTACK_SECRET_KEY')).update(body).digest('hex');
  assert.equal((await call('paystack-webhook', { body })).status, 401);
  assert.equal((await call('paystack-webhook', { body, headers: { 'x-paystack-signature': 'a'.repeat(128) } })).status, 401);
  assert.equal((await call('paystack-webhook', { body: body.replace('300000', '100'), headers: { 'x-paystack-signature': sig } })).status, 401);
  assert.equal((await ada.c.from('passes').select('*')).data!.length, 0);
  for (let i = 0; i < 2; i++) assert.equal((await call('paystack-webhook', { body, headers: { 'x-paystack-signature': sig } })).status, 200);
  assert.equal((await ada.c.from('passes').select('*')).data!.length, 1);
  assert.equal((await bola.c.from('passes').select('*')).data!.length, 0);
});

test('the door accepts a pass once', async () => {
  const pass = (await ada.c.from('passes').select('token').single()).data!.token;
  assert.equal((await door.c.rpc('staff_check', { p_pass: pass })).status, 403, 'not staff yet');
  // The service key cannot write here through the API either, so the first staff member is added in SQL.
  const { execFileSync } = await import('node:child_process');
  execFileSync('psql', [env('DB_URL'), '-v', 'ON_ERROR_STOP=1', '-c', `insert into public.staff (user_id, store_id, role) values ('${door.id}', 'ketu', 'door')`]);
  assert.equal((await door.c.rpc('staff_check', { p_pass: pass })).data.result, 'ok');
  assert.equal((await door.c.rpc('staff_check', { p_pass: pass })).data.result, 'used');
});

test('photo upload: only the owner, only real pictures, always private', async () => {
  const { data: id, error } = await ada.c.rpc('ask_return', { p_order: order.id, p_product: 'bread', p_qty: 1, p_reason: 'spoilt' });
  assert.equal(error, null);
  const send = async (c: SupabaseClient, b: Uint8Array | string, which = id) => (await call(`return-photo?return=${which}`, { headers: await bearer(c), body: b as BodyInit })).status;
  const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, ...Array(64).fill(1)]);
  assert.equal(await send(ada.c, '<svg onload="alert(1)"></svg>'.padEnd(80)), 415);
  assert.equal(await send(ada.c, new Uint8Array(3 * 1024 * 1024 + 10)), 413);
  assert.equal(await send(bola.c, png), 404);
  assert.equal(await send(ada.c, png, '../../x'), 400);
  assert.equal(await send(ada.c, png), 200);
  const path = `${ada.id}/${id}.png`;
  assert.equal((await ada.c.storage.from('return-photos').download(path)).error, null);
  assert.ok((await bola.c.storage.from('return-photos').download(path)).error);
  assert.ok((await fresh().storage.from('return-photos').download(path)).error);
  assert.notEqual((await fetch(`${url}/storage/v1/object/public/return-photos/${path}`)).status, 200);
  assert.ok((await ada.c.storage.from('return-photos').upload(`${ada.id}/evil.html`, '<script>', { contentType: 'image/png' })).error);
});

test('functions say nothing useful to the wrong caller', async () => {
  assert.equal((await call('push')).status, 401);
  assert.equal((await call('push', { headers: { 'x-cron-secret': 'guess' } })).status, 401);
  assert.equal((await call('pay-start', { body: JSON.stringify({ order: order.id }) })).status, 401);
  const paid = await call('pay-start', { headers: await bearer(ada.c), body: JSON.stringify({ order: order.id }) });
  assert.equal(paid.status, 409);
  const others = await call('pay-start', { headers: await bearer(bola.c), body: JSON.stringify({ order: order.id }) });
  assert.equal(others.status, 404);
  const from = await call('pay-start', { headers: { ...(await bearer(bola.c)), origin: 'https://evil.example' }, body: '{}' });
  assert.notEqual(from.headers.get('access-control-allow-origin'), 'https://evil.example');
});

test('passwords are stored as slow hashes', async () => {
  const { execFileSync } = await import('node:child_process');
  const h = execFileSync('psql', [env('DB_URL'), '-Atc', `select encrypted_password from auth.users where id = '${ada.id}'`], { encoding: 'utf8' }).trim();
  assert.match(h, /^\$(2[aby]|argon2)/);
  assert.ok(!h.includes(PASS));
});

test('deleting an account ends it', async () => {
  assert.equal((await bola.c.rpc('delete_my_account')).error, null);
  assert.ok((await fresh().auth.signInWithPassword({ email: bola.mail, password: PASS })).error);
  assert.equal((await root.auth.admin.getUserById(bola.id)).data.user, null);
});
