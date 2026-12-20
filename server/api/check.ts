// Pure checks with no network, so they can be tested on their own.

const enc = new TextEncoder();

/** Compares in the same time whether the first or last letter is wrong. */
export function same(a: string, b: string): boolean {
  const x = enc.encode(a);
  const y = enc.encode(b);
  let diff = x.length ^ y.length;
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0);
  return diff === 0;
}

/** Paystack signs the exact bytes of the body with HMAC SHA 512. */
export async function signedByPaystack(body: string, signature: string | null, secret: string): Promise<boolean> {
  if (!secret || !signature || !/^[0-9a-f]{128}$/.test(signature)) return false;
  const key = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-512' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, enc.encode(body)));
  return same([...mac].map((b) => b.toString(16).padStart(2, '0')).join(''), signature);
}

export const isUuid = (s: unknown): s is string =>
  typeof s === 'string' && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(s);

export const goodEmail = (s: unknown): s is string => typeof s === 'string' && s.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);
export const goodPassword = (s: unknown): s is string =>
  typeof s === 'string' && s.length >= 10 && s.length <= 72 && /[a-z]/i.test(s) && /\d/.test(s);
export const goodCode = (s: unknown): s is string => typeof s === 'string' && /^\d{6}$/.test(s);
