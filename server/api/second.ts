// The manager's second step: the six digit codes an authenticator app makes (RFC 6238).
import { createCipheriv, createDecipheriv, createHmac, hkdfSync, randomBytes } from 'node:crypto';

const abc = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';

export const newSecret = () => [...randomBytes(32)].map((b) => abc[b & 31]).join('');

const bytes = (secret: string) => {
  const bits = [...secret].map((c) => abc.indexOf(c).toString(2).padStart(5, '0')).join('');
  return Buffer.from(bits.match(/.{8}/g)!.map((b) => parseInt(b, 2)));
};

export function codeAt(secret: string, counter: number): string {
  const c = Buffer.alloc(8);
  c.writeBigUInt64BE(BigInt(counter));
  const h = createHmac('sha1', bytes(secret)).update(c).digest();
  return String((h.readUInt32BE(h[19] & 15) & 0x7fffffff) % 1e6).padStart(6, '0');
}

/** Which half minute a code belongs to, or null. One step of clock drift each way is fine. */
export function counterFor(secret: string, code: string, now = Date.now()): number | null {
  const c = Math.floor(now / 30_000);
  return [c, c - 1, c + 1].find((x) => codeAt(secret, x) === code) ?? null;
}

// Keys are scrambled with AES 256 GCM, so a copy of the database alone cannot make codes.
const lock = (pass: string) => Buffer.from(hkdfSync('sha256', pass, 'bokku', 'second step', 32));

export function scramble(text: string, pass: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', lock(pass), iv);
  const body = Buffer.concat([c.update(text, 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), body]).toString('base64url');
}

export function open(box: string, pass: string): string {
  const b = Buffer.from(box, 'base64url');
  const d = createDecipheriv('aes-256-gcm', lock(pass), b.subarray(0, 12), { authTagLength: 16 });
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString('utf8');
}
