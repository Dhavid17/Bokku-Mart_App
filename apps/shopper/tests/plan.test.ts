import assert from 'node:assert/strict';
import test from 'node:test';
import { readPass, writePass, itemsToCheck } from '@bokku/shared/pass';
import { plan, settle } from '../src/lib/plan.ts';
import { meals, shopFor } from '../src/data/meals.ts';
import { products } from '@bokku/shared/catalog';
import { readList, writeList } from '../src/lib/reader.ts';

const at = (s: string) => Date.parse(`${s}+01:00`);
const base = { basket: {}, basketAt: 0, orders: [], forecast: [], live: false, wants: { orders: true, offers: true, refills: true } };
const now = at('2026-12-19T10:00');

test('left basket: an hour later, then once the next day, never at night', () => {
  const f = { ...base, basket: { bread: 2, eggs: 1, rice5: 1 }, basketAt: now };
  const [a, b] = plan(f, now);
  assert.equal(a.at, at('2026-12-19T11:00'));
  assert.equal(a.body, 'Bread, eggs and 1 more for ₦14,800. Finish in one tap.');
  assert.equal(b.at, at('2026-12-20T08:30'));
  assert.equal(plan({ ...f, basketAt: at('2026-12-19T22:30') }, at('2026-12-19T22:31'))[0].at, at('2026-12-20T08:30'));
  assert.equal(settle(at('2026-12-20T03:00')), at('2026-12-20T08:30'));
  assert.equal(plan(f, at('2026-12-22T10:00')).length, 0, 'it gives up after two');
  assert.equal(plan({ ...f, wants: { ...base.wants, offers: false } }, now).length, 0, 'off means off');
});

test('orders and the weekly total', () => {
  const o = { code: 'ABCDEF', at: now, storeId: 'ketu', lines: [], total: 5000, mode: 'collect' as const };
  const p = plan({ ...base, orders: [o] }, now);
  assert.deepEqual(p.map((n) => n.id), ['pack.ABCDEF', 'ready.ABCDEF', 'care.ABCDEF', 'week']);
  assert.equal(p[3].at, at('2026-12-20T17:00'), '20 December 2026 is a Sunday');
  assert.deepEqual(plan({ ...base, orders: [o], live: true }, now).map((n) => n.id), ['week'], 'the server sends the rest');
});

test('a pitch pass survives the trip between phones', () => {
  const p = { code: 'ABC234', storeId: 'ketu', mode: 'aisle' as const, at: now, lines: [{ id: 'bread', qty: 2 }, { id: 'rice5', qty: 1 }] };
  assert.deepEqual(readPass(writePass(p)), p);
  for (const bad of ['', 'PITCH1.ABC234.ketu.A.zzzz.', 'PITCH1.ABC234.ketu.A.abcd12.bread:0', 'PITCH1.ABC234.ketu.A.abcd12.gold:1', 'https://example.com', 'x'.repeat(5000)]) assert.equal(readPass(bad), null);
  assert.equal(itemsToCheck('ABC234', 50_000, p.lines).length, 2);
});

test('meals scale to whole packs', () => {
  const q = (id: string, n: number) => Object.fromEntries(shopFor(meals.find((m) => m.id === id)!, n).map((l) => [l.id, l.qty]));
  assert.equal(q('noodles', 4).noodle, 6);
  assert.equal(q('jollof', 6).rice5, 1);
  assert.equal(q('jollof', 50).rice5, 2);
});

test('a shared list can be read back', () => {
  for (const p of products) assert.deepEqual(readList(writeList({ [p.id]: 3 })).map((r) => [r.product?.id, r.qty]), [[p.id, 3]], writeList({ [p.id]: 3 }));
});
