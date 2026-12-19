import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import test from 'node:test';
import { isUuid, pictureType, same, signedByPaystack, withoutPlace } from '../functions/_shared/check.ts';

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

test('uploads are judged by their bytes', () => {
  const pad = (h: number[]) => new Uint8Array([...h, ...Array(40).fill(0)]);
  assert.equal(pictureType(pad([0xff, 0xd8, 0xff, 0xe0]))?.ext, 'jpg');
  assert.equal(pictureType(pad([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))?.ext, 'png');
  for (const bad of ['<svg onload=alert(1)>', '<html><script>alert(1)</script>', 'MZ', '%PDF 1.7', 'GIF89a'])
    assert.equal(pictureType(new TextEncoder().encode(bad.padEnd(64))), null, bad);
});

test('location data is removed from a photo', () => {
  const seg = (m: number, text: string) => [0xff, m, 0, text.length + 2, ...new TextEncoder().encode(text)];
  const jpg = new Uint8Array([0xff, 0xd8, ...seg(0xe0, 'JFIF'), ...seg(0xe1, 'Exif GPS 6.60 3.38'), ...seg(0xdb, 'table'), 0xff, 0xda, 1, 2, 3, 0xff, 0xd9]);
  const out = new TextDecoder('latin1').decode(withoutPlace(jpg));
  assert.ok(!out.includes('GPS') && out.includes('JFIF') && out.includes('table'));
  assert.equal(withoutPlace(jpg).at(-1), 0xd9);
});

test('ids', () => assert.ok(isUuid('7b0c2f0e-5d0c-4f43-9b53-0f6f6f6b1a11') && !isUuid(`' or 1=1`) && !isUuid(null)));
