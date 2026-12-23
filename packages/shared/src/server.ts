import { vault } from './session';

// The address is public by design. What each person may do is decided on the server and in the database.
const url = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/+$/, '');

/** With no server set, the app runs in pitch mode with sample data and no accounts. */
export const live = /^https:\/\/|^http:\/\/(127\.0\.0\.1|localhost):/.test(url);

export type User = { id: string; email: string };
export type Session = { token: string; user: User };

/** An answer from the server in words a person can read. `status` 0 means it was never reached. */
export class Refused extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

const KEPT = 'bokku.session';
let session: Session | null = null;
let ready = !live;
const watchers = new Set<() => void>();
const loading: Promise<void> = live
  ? vault.getItem(KEPT).then((s) => { session = s ? (JSON.parse(s) as Session) : null; }).catch(() => {}).then(() => { ready = true; watchers.forEach((f) => f()); })
  : Promise.resolve();

async function keep(next: Session | null): Promise<void> {
  session = next;
  watchers.forEach((f) => f());
  try { await (next ? vault.setItem(KEPT, JSON.stringify(next)) : vault.removeItem(KEPT)); } catch { /* Stays signed in until the app closes. */ }
}

async function post<T>(path: string, body: object): Promise<T> {
  if (!live) throw new Refused(0, 'This needs the live server.');
  await loading;
  const used = session?.token;
  const stop = new AbortController();
  const t = setTimeout(() => stop.abort(), 25_000);
  let r: Response;
  let out: any;
  try {
    r = await fetch(url + path, {
      method: 'POST', body: JSON.stringify(body), signal: stop.signal, credentials: 'omit',
      headers: { 'content-type': 'application/json', ...(used ? { authorization: `Bearer ${used}` } : {}) },
    });
    out = await r.json();
  } catch { throw new Refused(0, 'No connection. Check your network and try again.'); } finally { clearTimeout(t); }
  // The session ended on the server, so it ends here too.
  if (r.status === 401 && used && session?.token === used) await keep(null);
  if (!r.ok) throw new Refused(r.status, typeof out?.message === 'string' ? out.message : 'Something went wrong. Try again.');
  return out as T;
}

/** Calls one server function and returns its answer, or throws words a person can read. */
export const ask = <T = void>(name: string, args: Record<string, unknown> = {}) => post<T>(`/ask/${name}`, args);
export const payFor = (order: string) => post<{ url?: string; paid?: boolean }>('/pay', { order });
export const topUp = (amount: number) => post<{ id: string; url?: string; paid?: boolean }>('/wallet/topup', { amount });
export const second = {
  begin: () => post<{ ready: boolean; secret?: string }>('/second/begin', {}),
  check: (code: string) => post('/second/check', { code }),
};

type Entered = { signedIn?: boolean; token?: string; user?: User; confirm?: boolean };
const enter = async (r: Entered) => { if (r.signedIn && r.token && r.user) await keep({ token: r.token, user: r.user }); return r; };

export const account = {
  now: () => session,
  ready: () => ready,
  signedIn: async () => { await loading; return !!session; },
  watch: (f: () => void) => { watchers.add(f); return () => void watchers.delete(f); },
  signIn: async (email: string, password: string) => enter(await post<Entered>('/account/in', { email, password })),
  join: (name: string, email: string, password: string) => post('/account/up', { name, email, password }),
  confirm: async (email: string, code: string) => enter(await post<Entered>('/account/confirm', { email, code })),
  resend: (email: string) => post('/account/resend', { email }),
  forgot: (email: string) => post('/account/forgot', { email }),
  reset: async (email: string, code: string, password: string) => enter(await post<Entered>('/account/reset', { email, code, password })),
  // The phone forgets first, so signing out works with no network. The server is told when it can be.
  signOut: async () => {
    const told = session ? post('/ask/sign_out', {}).catch(() => {}) : null;
    await keep(null);
    await told;
  },
};
