// The only way in. Phones call this, and this calls the database. The database has no public address for apps.
import { createHash } from 'node:crypto';

import { goodCode, goodEmail, goodPassword, isUuid, signedByPaystack } from './check.ts';
import { counterFor, newSecret, open, scramble } from './second.ts';

export type Query = { query: string; params: (string | null)[] };
/** Runs the queries as one transaction and returns the rows of each. Throws { code, message } from the database. */
export type Run = (queries: Query[]) => Promise<Record<string, any>[][]>;
export type Env = {
  run: Run; authUrl: string; self: string; stepKey: string;
  paystack?: string; practice?: boolean; expoToken?: string; origins?: string[];
};

class Stop extends Error { status: number; code?: string; constructor(status: number, message: string, code?: string) { super(message); this.status = status; this.code = code; } }
type Role = 'guest' | 'user' | 'server';

// Every database function a phone may name, with the type of each value. Anything else does not exist.
const calls: Record<string, string> = {
  my_orders: '', my_messages: 'p_read boolean', my_job: '', say_offers: 'p_on boolean',
  watch_stock: 'p_store text, p_product text, p_on boolean', watch_price: 'p_product text, p_below int',
  save_basket: 'p_store text, p_lines jsonb', place_order: 'p_key uuid, p_store text, p_mode text, p_if_missing text, p_lines jsonb',
  ask_return: 'p_order uuid, p_product text, p_qty int, p_reason text',
  save_push_token: 'p_token text, p_app text', forget_push_token: 'p_token text', sign_out: '', delete_my_account: '',
  staff_queue: '', staff_start: 'p_order uuid', staff_line: 'p_order uuid, p_product text, p_state text, p_swap text',
  staff_ready: 'p_order uuid, p_bags int', staff_check: 'p_pass text', staff_stock: 'p_product text, p_level text',
  manager_today: '', manager_set_staff: 'p_email text, p_role text, p_active boolean', manager_refund: 'p_return uuid',
  manager_set_price: 'p_product text, p_price int',
  my_rewards: '', pay_with_wallet: 'p_order uuid', claim_task: 'p_task text', redeem_points: 'p_blocks int',
  game_today: '', game_play: 'p_picks jsonb',
};
const sql = new Map(Object.entries({ ...calls, shelves: 'p_store text' }).map(([name, list]) => {
  const args = list ? list.split(', ').map((a) => a.split(' ')) : [];
  return [name, { names: args.map((a) => a[0]), query: `select public.${name}(${args.map(([n, t], i) => `${n} => $${i + 1}::${t}`).join(', ')}) as r` }];
}));

const text = (v: unknown) => (v === null || v === undefined ? null : typeof v === 'string' ? v : JSON.stringify(v));
const short = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 24);

export function make(env: Env) {
  /** Checks the token, steps down to a role with few rights, then runs. All in one transaction. */
  const as = async (role: Role, token: string | null, ...queries: Query[]) => {
    const rows = await env.run([
      { query: 'select app.enter($1) as r', params: [token] },
      { query: `set local role bokku_${role}`, params: [] },
      ...queries,
    ]);
    return { me: rows[0][0]?.r as { id: string; email: string } | null, rows: rows.slice(2) };
  };
  const one = async (role: Role, token: string | null, query: string, ...params: (string | null)[]) => (await as(role, token, { query, params })).rows[0][0]?.r;
  const slow = (...limits: [string, number, number][]) =>
    as('server', null, ...limits.map(([k, n, s]) => ({ query: 'select public.hit_limit($1, $2::int, $3::int)', params: [k, String(n), String(s)] })));

  /** Neon Auth checks passwords, hashes them and sends the codes. */
  const auth = async (path: string, body: unknown) => {
    const r = await fetch(env.authUrl + path, {
      method: 'POST', headers: { 'content-type': 'application/json', origin: env.self }, body: JSON.stringify(body), signal: AbortSignal.timeout(15_000),
    });
    const out: any = await r.json().catch(() => null);
    if (r.status === 429) throw new Stop(429, 'Too many tries. Wait a little and try again.');
    if (r.status >= 500) throw new Error(`accounts said ${r.status}`);
    const cookie = r.headers.getSetCookie().map((c) => /session_token=([^;]+)/.exec(c)?.[1]).find(Boolean);
    return { ok: r.ok, code: out?.code as string | undefined, token: (out?.token ?? (cookie && decodeURIComponent(cookie).split('.')[0]) ?? null) as string | null };
  };

  const session = async (token: string | null) => {
    if (!token) return { signedIn: false };
    const { me } = await as('guest', token);
    if (!me) throw new Stop(401, 'Sign in first.');
    return { signedIn: true, token, user: me };
  };
  const wrong = () => new Stop(400, 'That did not work. Check what you typed and try again.');

  const push = async () => {
    const due: any[] = (await one('server', null, `select coalesce(jsonb_agg(to_jsonb(t)), '[]') as r from public.take_pushes(500) t`)) ?? [];
    const gone: string[] = [];
    for (let i = 0; i < due.length; i += 100) {
      const part = due.slice(i, i + 100);
      const r = await fetch('https://exp.host/--/api/v2/push/send', {
        method: 'POST',
        headers: { 'content-type': 'application/json', ...(env.expoToken ? { authorization: `Bearer ${env.expoToken}` } : {}) },
        body: JSON.stringify(part.map((m) => ({
          to: m.token, title: m.title, body: m.body, data: { url: m.url }, channelId: m.kind === 'order' || m.kind === 'staff' ? 'orders' : 'refill',
        }))),
        signal: AbortSignal.timeout(15_000),
      });
      const out: any = await r.json().catch(() => null);
      (out?.data ?? []).forEach((t: any, k: number) => { if (t?.details?.error === 'DeviceNotRegistered') gone.push(part[k].token); });
    }
    if (gone.length) await one('server', null, `select public.drop_push_tokens(array(select jsonb_array_elements_text($1::jsonb))) as r`, JSON.stringify(gone));
  };
  // Messages leave straight after the answer. The clock sends any that were missed.
  const pushSoon = () => void push().catch((e) => console.error('push', e instanceof Error ? e.message : 'failed'));

  const confirmed = (event: string, order: string, kobo: unknown, currency: unknown) =>
    one('server', null, 'select public.payment_confirmed($1, $2::uuid, $3::bigint, $4) as r', event, order, text(kobo), text(currency));

  type Ctx = { body: any; token: string | null; ip: string; raw: string; req: Request };
  const account = async (step: string, { body, ip, token }: Ctx) => {
    if (step === 'me') return session(token);
    const mail = typeof body.email === 'string' ? body.email.trim().toLowerCase() : '';
    if (!goodEmail(mail)) throw new Stop(400, 'Type your full email address.');
    const who = short(mail);
    const weak = () => new Stop(400, 'Use 10 or more characters with letters and numbers.');
    if (step === 'in') {
      if (typeof body.password !== 'string' || body.password.length > 72) throw wrong();
      await slow([`in:${who}:${ip}`, 10, 900], [`in:${who}`, 50, 900], [`in:${ip}`, 100, 900]);
      const r = await auth('/sign-in/email', { email: mail, password: body.password });
      if (r.code === 'EMAIL_NOT_VERIFIED') return { confirm: true };
      if (!r.ok || !r.token) throw wrong();
      return session(r.token);
    }
    if (step === 'confirm' || step === 'reset') {
      if (!goodCode(body.code)) throw wrong();
      if (step === 'reset' && !goodPassword(body.password)) throw weak();
      await slow([`code:${who}`, 12, 900], [`code:${ip}`, 100, 900]);
      if (step === 'confirm') {
        const r = await auth('/email-otp/verify-email', { email: mail, otp: body.code });
        if (!r.ok) throw wrong();
        return session(r.token);
      }
      if (!(await auth('/email-otp/reset-password', { email: mail, otp: body.code, password: body.password })).ok) throw wrong();
      return session((await auth('/sign-in/email', { email: mail, password: body.password })).token);
    }
    // These three send an email. The answer is the same whether or not the address has an account.
    if (step === 'up' && !goodPassword(body.password)) throw weak();
    await slow([`mail:${who}`, 6, 3600], [`mail:${ip}`, 60, 3600]);
    if (step === 'up') await auth('/sign-up/email', { email: mail, password: body.password, name: String(body.name ?? '').trim().slice(0, 60) || 'Shopper' });
    else if (step === 'resend') await auth('/email-otp/send-verification-otp', { email: mail, type: 'email-verification' });
    else await auth('/email-otp/request-password-reset', { email: mail });
    return { ok: true };
  };

  const toppedUp = (event: string, topup: string, kobo: unknown, currency: unknown) =>
    one('server', null, 'select public.topup_confirmed($1, $2::uuid, $3::bigint, $4) as r', event, topup, text(kobo), text(currency));

  /** Starts a card payment on Paystack's own page, or in practice mode marks it paid at once with no money. */
  const card = async (what: 'order' | 'topup', id: string, naira: number, email: string) => {
    if (!env.paystack) {
      if (!env.practice) throw new Stop(503, 'Paying is not switched on yet.');
      // Practice: no card and no money. It can only run while no Paystack key is set.
      const done = what === 'order' ? await confirmed(`practice.${id}`, id, naira * 100, 'NGN') : await toppedUp(`practice.${id}`, id, naira * 100, 'NGN');
      if (done !== 'paid') throw new Stop(409, 'This is already paid.');
      pushSoon();
      return { paid: true };
    }
    const r = await fetch('https://api.paystack.co/transaction/initialize', {
      method: 'POST',
      headers: { authorization: `Bearer ${env.paystack}`, 'content-type': 'application/json' },
      // A fresh reference each time lets someone try again after a failed card.
      body: JSON.stringify({ email, amount: naira * 100, currency: 'NGN', reference: `${id}.${Date.now()}`, metadata: { [what]: id } }),
      signal: AbortSignal.timeout(15_000),
    });
    const url = ((await r.json().catch(() => null)) as any)?.data?.authorization_url;
    if (!r.ok || typeof url !== 'string' || !url.startsWith('https://checkout.paystack.com/')) throw new Error(`Paystack said ${r.status}`);
    return { url };
  };

  const pay = async ({ body, token }: Ctx) => {
    if (!isUuid(body.order)) throw new Stop(400, 'That order cannot be read.');
    const { me, rows } = await as('user', token, { query: 'select public.order_to_pay($1::uuid) as r', params: [body.order] });
    return card('order', body.order, rows[0][0].r as number, me!.email);
  };

  const topup = async ({ body, token }: Ctx) => {
    if (!Number.isInteger(body.amount)) throw new Stop(400, 'Choose an amount.');
    const { me, rows } = await as('user', token, { query: 'select public.topup_start($1::int) as r', params: [String(body.amount)] });
    const id = rows[0][0].r as string;
    return { id, ...(await card('topup', id, body.amount, me!.email)) };
  };

  // Nothing Paystack sends is believed until the signature on the exact bytes is checked.
  const paystack = async ({ raw, req }: Ctx) => {
    if (!(await signedByPaystack(raw, req.headers.get('x-paystack-signature'), env.paystack ?? ''))) throw new Stop(401, 'No');
    const event = JSON.parse(raw);
    const { order, topup } = event?.data?.metadata ?? {};
    if (event?.event !== 'charge.success' || event.data?.status !== 'success') return {};
    const said = isUuid(order) ? await confirmed(`paystack.${event.data.id}`, order, event.data.amount, event.data.currency)
      : isUuid(topup) ? await toppedUp(`paystack.${event.data.id}`, topup, event.data.amount, event.data.currency) : 'ignored';
    if (said === 'refused') console.warn('refused a payment for', order ?? topup);
    pushSoon();
    return {};
  };

  const second = async (step: string, { body, token }: Ctx) => {
    if (step === 'begin') {
      const secret = newSecret();
      if (await one('user', token, 'select public.second_begin($1) as r', scramble(secret, env.stepKey))) return { ready: true };
      return { ready: false, secret };
    }
    if (!goodCode(body.code)) throw wrong();
    const box = await one('user', token, 'select public.second_key() as r');
    const counter = box ? counterFor(open(box, env.stepKey), body.code) : null;
    if (counter === null || !(await one('user', token, 'select public.second_done($1::bigint) as r', String(counter)))) throw new Stop(400, 'That code did not work. Use the newest one.');
    return { ok: true };
  };

  const route = async (path: string, c: Ctx): Promise<unknown> => {
    const [, a, b, more] = path.split('/');
    if (more === undefined) {
      if (a === 'account' && ['me', 'in', 'up', 'confirm', 'resend', 'forgot', 'reset'].includes(b)) return account(b, c);
      if (a === 'ask' && b === 'shelves') {
        await slow([`shelves:${c.ip}`, 600, 600]);
        return { ...(await one('guest', null, sql.get(b)!.query, text(c.body.p_store))), practice: !env.paystack && !!env.practice };
      }
      if (a === 'ask' && Object.hasOwn(calls, b)) {
        const f = sql.get(b)!;
        const r = await one('user', c.token, f.query, ...f.names.map((n) => text(c.body[n])));
        if (/^(staff_(start|ready|check|stock)|manager_(refund|set_price)|pay_with_wallet)$/.test(b)) pushSoon();
        return r === '' ? null : r ?? null;
      }
      if (a === 'second' && (b === 'begin' || b === 'check')) return second(b, c);
      if (a === 'pay' && b === undefined) return pay(c);
      if (a === 'wallet' && b === 'topup') return topup(c);
      if (a === 'paystack' && b === undefined) return paystack(c);
      // Neon removes this header from outside calls, so only its own clock can send it.
      if (a === 'clock' && b === undefined && c.req.headers.get('x-neon-trigger-invocation-id')) {
        await one('server', null, 'select app.run_reminders() as r');
        await push();
        return {};
      }
    }
    throw new Stop(404, 'Not here');
  };

  return async function handle(req: Request): Promise<Response> {
    const origin = req.headers.get('origin') ?? '';
    const headers = new Headers({
      'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff', vary: 'origin',
      'strict-transport-security': 'max-age=63072000; includeSubDomains', 'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
    });
    // Only your own website may call from a browser. The phone apps send no origin.
    if (env.origins?.includes(origin)) {
      headers.set('access-control-allow-origin', origin);
      headers.set('access-control-allow-headers', 'authorization, content-type');
      headers.set('access-control-allow-methods', 'POST');
    }
    const reply = (status: number, body: unknown) => new Response(status === 204 ? null : JSON.stringify(body), { status, headers });
    if (req.method === 'OPTIONS') return reply(204, null);
    if (req.method !== 'POST') return reply(405, { message: 'Not allowed' });
    const path = new URL(req.url).pathname;
    try {
      if (Number(req.headers.get('content-length') ?? 0) > 60_000) throw new Stop(413, 'Too big');
      const raw = await req.text();
      if (raw.length > 60_000) throw new Stop(413, 'Too big');
      let body: any = {};
      if (raw) try { body = JSON.parse(raw); } catch { throw new Stop(400, 'That cannot be read.'); }
      if (typeof body !== 'object' || body === null || Array.isArray(body)) throw new Stop(400, 'That cannot be read.');
      const ip = short((req.headers.get('x-forwarded-for') ?? 'none').split(',').at(-1)!.trim());
      const token = /^Bearer ([A-Za-z0-9_-]{20,128})$/.exec(req.headers.get('authorization') ?? '')?.[1] ?? null;
      return reply(200, await route(path, { body, token, ip, raw, req }));
    } catch (e: any) {
      if (e instanceof Stop) return reply(e.status, { message: e.message });
      const said = /^PT(\d{3})$/.exec(e?.code ?? '');
      if (said) return reply(Number(said[1]), { message: e.message });
      // 22 and 23 are the database refusing a value of the wrong shape.
      if (/^2[23]/.test(e?.code ?? '')) return reply(400, { message: 'That cannot be read.' });
      console.error(path.slice(0, 40).replace(/[^\w/-]/g, ''), e?.code ?? (e instanceof Error ? e.message.slice(0, 80) : 'failed'));
      return reply(500, { message: 'Something went wrong. Try again.' });
    }
  };
}
