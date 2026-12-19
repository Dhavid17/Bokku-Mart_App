import assert from 'node:assert/strict';
import test from 'node:test';
import { product } from '@bokku/shared/catalog';
import { readPass, writePass } from '@bokku/shared/pass';
import { checkPitch, closest, jobFrom, moneyBack, waitWords, walk } from '../src/lib/rules.ts';
import type { Job, Line } from '../src/lib/types.ts';

const now = Date.UTC(2026, 11, 19, 12);
const line = (id: string, qty = 1, state: Line['state'] = 'waiting', swap: string | null = null): Line => ({ id, qty, state, swap });
const job = (status: Job['status']): Job => ({ id: '1', code: 'ABC234', status, ifMissing: 'swap', at: now, bags: 2, who: 'Ada', mine: true, lines: [line('bread', 1, 'packed'), line('eggs', 1, 'missing')] });
const pass = (over = {}) => writePass({ code: 'XYZ789', storeId: 'ketu', mode: 'aisle', at: now, lines: [{ id: 'bread', qty: 2 }], ...over });

test('door: good, used, old, wrong store, not packed, nonsense', () => {
  const c = (t: string, used = {}, jobs: Job[] = [], at = now) => checkPitch(t, 'ketu', used, jobs, at).result;
  assert.equal(c(pass()), 'ok');
  assert.equal(c(pass(), { XYZ789: now }), 'used');
  assert.equal(c(pass(), {}, [], now + 31 * 60_000), 'expired');
  assert.equal(c(pass({ storeId: 'ago' })), 'other store');
  assert.equal(c('abc234', {}, [job('packing')]), 'not ready');
  assert.equal(c('abc234', {}, [job('ready')]), 'ok');
  assert.equal(c('abc234', { ABC234: now }), 'used', 'a typed code is remembered after the order has left');
  assert.equal(c(pass({ mode: 'collect' })), 'to pack', 'a new order from the shopper app goes on the list');
  const j = jobFrom(readPass(pass({ mode: 'collect' }))!, now);
  assert.equal(c(pass({ mode: 'collect' }), {}, [j]), 'not ready');
  assert.equal(c(pass({ mode: 'collect' }), {}, [{ ...j, status: 'ready' }]), 'ok');
  assert.equal(c('hello'), 'unknown');
  assert.deepEqual(checkPitch('ABC234', 'ketu', {}, [job('ready')], now).lines, [{ id: 'bread', qty: 1 }]);
});

test('money back is never negative', () => {
  assert.equal(moneyBack([line('rice10', 1, 'swapped', 'rice5'), line('bread', 2, 'missing')]), 8300 + 3000);
  assert.equal(moneyBack([line('rice5', 1, 'swapped', 'rice10')]), 0);
});

test('swaps stay in the aisle, same thing first; the walk follows the shop', () => {
  assert.equal(closest(product('rice10'))[0].id, 'rice5');
  assert.ok(closest(product('soap')).every((p) => p.aisle === 'bath'));
  assert.deepEqual(walk([line('soap'), line('oil1'), line('bread', 1, 'packed'), line('eggs')]).map((l) => l.id), ['eggs', 'oil1', 'soap', 'bread']);
  assert.equal(waitWords(now - 17 * 60_000, now), 'Late, waiting 17 min');
});
