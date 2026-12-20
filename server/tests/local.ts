// The real server code on this computer: plain Postgres, and a stand in for Neon Auth that shows its codes to the tests.
import { createServer, type IncomingMessage } from 'node:http';
import { randomInt, randomUUID } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import type { AddressInfo } from 'node:net';
import pg from 'pg';

import { make, type Env, type Run } from '../api/app.ts';

const root = new URL('../', import.meta.url);
const read = async (q: IncomingMessage) => { const b: Buffer[] = []; for await (const c of q) b.push(c as Buffer); return Buffer.concat(b); };

export async function local(extra: Partial<Env> = {}, port = 0) {
  const base = process.env.TEST_DB ?? 'postgres://postgres@127.0.0.1:5432/postgres';
  const name = `bokku_api_${process.pid}_${randomInt(1e6)}`;
  const boss = new pg.Client(base);
  await boss.connect();
  await boss.query(`create database ${name}`);
  const pool = new pg.Pool({ connectionString: base.replace(/\/[^/]*$/, `/${name}`), max: 6 });
  pool.on('error', () => {}); // A message still leaving while the test shuts down.
  await pool.query(readFileSync(new URL('tests/shim.sql', root), 'utf8'));
  for (const f of readdirSync(new URL('db/', root)).filter((f) => /^\d/.test(f)).sort()) await pool.query(readFileSync(new URL(`db/${f}`, root), 'utf8'));

  const run: Run = async (queries) => {
    const c = await pool.connect();
    try {
      await c.query('begin');
      const out = [];
      for (const q of queries) out.push((await c.query(q.query, q.params)).rows);
      await c.query('commit');
      return out;
    } catch (e) { await c.query('rollback'); throw e; } finally { c.release(); }
  };

  const codes = new Map<string, string>();
  const words = new Map<string, string>();
  const mail = (kind: string, email: string) => codes.set(`${kind}:${email}`, String(randomInt(1e6)).padStart(6, '0'));
  const user = async (email: string) => (await pool.query('select id, "emailVerified" ok from neon_auth."user" where email = $1', [email])).rows[0];
  const enter = async (id: string) => {
    const token = randomUUID().replaceAll('-', '');
    await pool.query('insert into neon_auth.session (token, "userId") values ($1, $2)', [token, id]);
    return token;
  };
  const accounts = createServer(async (q, s) => {
    const b = JSON.parse((await read(q)).toString());
    const say = (code: number, body: unknown) => { s.writeHead(code, { 'content-type': 'application/json' }); s.end(JSON.stringify(body)); };
    const u = await user(b.email);
    if (q.headers.origin !== 'https://self.test') return say(403, { code: 'INVALID_ORIGIN' });
    if (q.url === '/sign-up/email') {
      if (!u) { await pool.query('insert into neon_auth."user" (email, name) values ($1, $2)', [b.email, b.name]); words.set(b.email, b.password); mail('verify', b.email); }
      return say(200, { token: null, user: {} });
    }
    if (q.url === '/sign-in/email') {
      if (!u || words.get(b.email) !== b.password) return say(401, { code: 'INVALID_EMAIL_OR_PASSWORD' });
      if (!u.ok) { mail('verify', b.email); return say(403, { code: 'EMAIL_NOT_VERIFIED' }); }
      return say(200, { token: await enter(u.id), user: {} });
    }
    if (q.url === '/email-otp/verify-email') {
      if (!u || codes.get(`verify:${b.email}`) !== b.otp) return say(400, { code: 'INVALID_OTP' });
      await pool.query('update neon_auth."user" set "emailVerified" = true where id = $1', [u.id]);
      return say(200, { status: true, token: await enter(u.id) });
    }
    if (q.url === '/email-otp/send-verification-otp') { if (u) mail('verify', b.email); return say(200, { success: true }); }
    if (q.url === '/email-otp/request-password-reset') { if (u) mail('reset', b.email); return say(200, { success: true }); }
    if (q.url === '/email-otp/reset-password') {
      if (!u || codes.get(`reset:${b.email}`) !== b.otp) return say(400, { code: 'INVALID_OTP' });
      words.set(b.email, b.password);
      await pool.query('delete from neon_auth.session where "userId" = $1', [u.id]);
      return say(200, { success: true });
    }
    say(404, {});
  });
  await new Promise<void>((f) => accounts.listen(0, '127.0.0.1', f));

  const handle = make({ run, authUrl: `http://127.0.0.1:${(accounts.address() as AddressInfo).port}`, self: 'https://self.test', stepKey: 'local only', ...extra });
  const web = createServer(async (q, s) => {
    const body = await read(q);
    const r = await handle(new Request(`http://x${q.url}`, { method: q.method, headers: q.headers as Record<string, string>, body: body.length ? new Uint8Array(body) : undefined }));
    s.writeHead(r.status, Object.fromEntries(r.headers)); s.end(Buffer.from(await r.arrayBuffer()));
  });
  await new Promise<void>((f) => web.listen(port, '127.0.0.1', f));
  return {
    url: `http://127.0.0.1:${(web.address() as AddressInfo).port}`, pool, codes,
    async close() {
      web.close(); accounts.close(); web.closeAllConnections(); accounts.closeAllConnections();
      await pool.end();
      await boss.query(`drop database ${name} with (force)`);
      await boss.end();
    },
  };
}
