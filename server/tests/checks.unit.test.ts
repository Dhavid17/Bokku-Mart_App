import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import { goodEmail, goodPassword, isUuid, same, signedByPaystack } from '../api/check.ts';
import { codeAt, counterFor, newSecret, open, scramble } from '../api/second.ts';

const secret = 'test only value';
const sign = (b: string, s = secret) => createHmac('sha512', s).update(b).digest('hex');

test('webhook signature: only the real one passes', async () => {
  const body = '{"event":"charge.success"}';
  assert.ok(await signedByPaystack(body, sign(body), secret));
  assert.ok(!(await signedByPaystack(`${body} `, sign(body), secret)), 'one changed byte');
  assert.ok(!(await signedByPaystack(body, sign(body, 'other'), secret)));
  assert.ok(!(await signedByPaystack(body, null, secret)));
  assert.ok(!(await signedByPaystack(body, '', secret)));
  assert.ok(!(await signedByPaystack(body, sign(body, ''), '')), 'a missing secret never passes');
});

test('constant time compare', () => {
  assert.ok(same('abc', 'abc') && !same('abc', 'abd') && !same('abc', 'abcd') && !same('', 'a'));
});

test('passwords and emails', () => {
  assert.ok(goodPassword('plantain4dodo'));
  for (const bad of ['short1', 'onlylettershere', '1234567890123', 'a1'.repeat(40), null, 12]) assert.ok(!goodPassword(bad), String(bad));
  assert.ok(goodEmail('ada@shop.ng') && !goodEmail('ada') && !goodEmail('a b@c.d') && !goodEmail({}));
});

test('authenticator codes follow the standard', () => {
  // The published examples from RFC 6238.
  const key = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
  assert.equal(codeAt(key, Math.floor(59 / 30)), '287082');
  assert.equal(codeAt(key, Math.floor(1111111109 / 30)), '081804');
  assert.equal(codeAt(key, Math.floor(20000000000 / 30)), '353130');
  const now = 1_700_000_000_000;
  const c = Math.floor(now / 30_000);
  assert.equal(counterFor(key, codeAt(key, c), now), c);
  assert.equal(counterFor(key, codeAt(key, c - 1), now), c - 1);
  assert.equal(counterFor(key, codeAt(key, c - 2), now), null, 'an old code is refused');
  assert.match(newSecret(), /^[A-Z2-7]{32}$/);
});

test('the second step key is unreadable without the server', () => {
  const box = scramble('SECRETKEY', 'server only');
  assert.ok(!box.includes('SECRETKEY'));
  assert.equal(open(box, 'server only'), 'SECRETKEY');
  assert.throws(() => open(box, 'other'));
  assert.notEqual(box, scramble('SECRETKEY', 'server only'));
});

test('ids', () => assert.ok(isUuid('7b0c2f0e-5d0c-4f43-9b53-0f6f6f6b1a11') && !isUuid(`' or 1=1`) && !isUuid(null)));
