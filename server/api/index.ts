import { make, type Run } from './app.ts';

// Neon gives the function its own database address. It is never written down anywhere.
const env = process.env;
const address = env.DATABASE_URL!;
const url = `https://${new URL(address).hostname.replace(/^[^.]+/, 'api')}/sql`;

const run: Run = async (queries) => {
  const r = await fetch(url, {
    method: 'POST', headers: { 'content-type': 'application/json', 'neon-connection-string': address },
    body: JSON.stringify({ queries }), signal: AbortSignal.timeout(20_000),
  });
  const out: any = await r.json().catch(() => null);
  if (!r.ok || !out?.results) throw Object.assign(new Error(out?.code ? out.message : `database said ${r.status}`), { code: out?.code });
  return out.results.map((x: any) => x.rows);
};

const fetchAll = make({
  run, authUrl: env.NEON_AUTH_BASE_URL!, self: `https://${env.NEON_BRANCH_ID}-api${env.NEON_FUNCTION_HOST_SUFFIX}`,
  stepKey: env.STEP_KEY || new URL(address).password, paystack: env.PAYSTACK_SECRET_KEY, practice: env.PRACTICE_PAY === 'yes',
  expoToken: env.EXPO_ACCESS_TOKEN, origins: (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean),
});
export default { fetch: fetchAll };
