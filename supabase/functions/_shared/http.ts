import { createClient } from 'npm:@supabase/supabase-js@2.120.1';

/** Stops at once if a secret is missing, and names it without printing any value. */
export function need(name: string): string {
  const v = Deno.env.get(name);
  if (!v) throw new Error(`Missing secret ${name}`);
  return v;
}

const allowed = (Deno.env.get('ALLOWED_ORIGINS') ?? '').split(',').map((s) => s.trim()).filter(Boolean);

export function reply(req: Request, status: number, body: unknown): Response {
  const origin = req.headers.get('origin') ?? '';
  const headers = new Headers({
    'content-type': 'application/json',
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff',
    vary: 'origin',
  });
  // Only your own website may call from a browser. The phone apps send no origin.
  if (allowed.includes(origin)) {
    headers.set('access-control-allow-origin', origin);
    headers.set('access-control-allow-headers', 'authorization, apikey, content-type, x-client-info');
    headers.set('access-control-allow-methods', 'POST');
  }
  return new Response(status === 204 ? null : JSON.stringify(body), { status, headers });
}

export const admin = () =>
  createClient(need('SUPABASE_URL'), need('SUPABASE_SERVICE_ROLE_KEY'), { auth: { persistSession: false, autoRefreshToken: false } });

/** The signed in, confirmed shopper, checked with the auth server on every call. */
export async function shopper(req: Request) {
  const token = (req.headers.get('authorization') ?? '').replace(/^Bearer /i, '');
  if (!token) return null;
  const { data } = await admin().auth.getUser(token);
  return data.user?.email_confirmed_at && data.user.email ? { id: data.user.id, email: data.user.email } : null;
}

/** Wraps a handler so a crash gives the caller a plain message and the log a short one. */
export function serve(name: string, run: (req: Request) => Promise<Response>) {
  Deno.serve(async (req) => {
    if (req.method === 'OPTIONS') return reply(req, 204, null);
    if (req.method !== 'POST') return reply(req, 405, { message: 'Not allowed' });
    try {
      return await run(req);
    } catch (e) {
      console.error(name, e instanceof Error ? e.message : 'failed');
      return reply(req, 500, { message: 'Something went wrong. Try again.' });
    }
  });
}
