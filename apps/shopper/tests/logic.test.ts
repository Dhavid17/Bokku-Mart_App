import assert from 'node:assert/strict';
import test from 'node:test';
import { applySwap, passCode, suggestSwap, total } from '@bokku/shared/budget';
import { products, betterSize, product } from '@bokku/shared/catalog';
import { openWords } from '@bokku/shared/stores';
import { forecast, leftWords, nextReminder, type Order } from '../src/lib/refill.ts';
import { readList, search } from '../src/lib/reader.ts';

const DAY = 86_400_000;
const now = Date.UTC(2026, 11, 18, 12);
const order = (daysAgo: number, ...lines: [string, number][]): Order => ({
  code: 'X', at: now - daysAgo * DAY, storeId: 'ketu', mode: 'aisle', total: 0, lines: lines.map(([id, qty]) => ({ id, qty })),
});
const read = (s: string) => readList(s).map((r) => [r.product?.id ?? null, r.qty]);

test('reads a list the way people write one', () => {
  assert.deepEqual(read('2 bread, crate of eggs and 5kg rice'), [['bread', 2], ['eggs', 1], ['rice5', 1]]);
  assert.deepEqual(read('rice 10kg x2\n3 indomie\ncarton of indomie'), [['rice10', 2], ['noodle', 3], ['noodles40', 1]]);
  assert.deepEqual(read('palm oil, big oil, oil'), [['palmoil', 1], ['oil3', 1], ['oil1', 1]]);
  assert.deepEqual(read('tomatoe, sugarr, two maggi'), [['tomato', 1], ['sugar', 1], ['cubes', 2]]);
  assert.deepEqual(read('1. milo\n2. hypo'), [['cocoa', 1], ['bleach', 1]]);
  assert.deepEqual(read('laptop charger'), [[null, 1]]);
  assert.deepEqual(read('tooth paste; toilet roll; evaporated milk'), [['toothpaste', 1], ['tissue', 1], ['evap', 1]]);
});

test('every product is found by each of its own unique words', () => {
  for (const p of products) assert.ok(search(p.name).some((r) => r.id === p.id), p.id);
});

test('learns pace from past trips', () => {
  const [f] = forecast([order(9, ['bread', 1]), order(6, ['bread', 1]), order(3, ['bread', 1])], {}, now + DAY / 2);
  assert.equal(f.everyDays, 3);
  assert.equal(f.daysLeft, 0);
  const [two] = forecast([order(6, ['bread', 1]), order(3, ['bread', 2])], {}, now);
  assert.equal(two.daysLeft, 3, 'two loaves last twice as long');
});

test('needs two trips before guessing, and respects the shopper', () => {
  assert.equal(forecast([order(3, ['eggs', 1])], {}, now).length, 0);
  assert.equal(forecast([order(3, ['eggs', 1])], { eggs: { everyDays: 10 } }, now)[0].daysLeft, 7);
  assert.equal(forecast([order(6, ['eggs', 1]), order(3, ['eggs', 1])], { eggs: { off: true } }, now).length, 0);
});

test('reminder lands at 6pm Lagos the evening before', () => {
  const list = forecast([order(10, ['sugar', 1]), order(3, ['sugar', 1])], {}, now);
  const r = nextReminder(list, now);
  assert.equal(new Date(r!.at).toISOString(), '2026-12-21T17:00:00.000Z');
  assert.deepEqual(r!.ids, ['sugar']);
});

test('budget picks the smallest swap that fits', () => {
  const b = { rice10: 1, oil3: 1 };
  const s = suggestSwap(b, total(b) - 5000)!;
  assert.equal(s.from.id, 'oil3');
  assert.ok(total(applySwap(b, s)) <= total(b) - 5000);
  assert.equal(suggestSwap(b, 99999), null);
});

test('barcodes are unique and valid, codes avoid lookalikes', () => {
  assert.equal(new Set(products.map((p) => p.barcode)).size, products.length);
  for (const { barcode } of products) {
    const sum = [...barcode].reduce((s, d, i) => s + Number(d) * (i % 2 ? 3 : 1), 0);
    assert.equal(sum % 10, 0);
  }
  for (let i = 0; i < 200; i++) assert.match(passCode(), /^[A-HJ-NP-Z2-9]{6}$/);
});

test('words', () => {
  assert.equal(leftWords(1), 'Finishes tomorrow');
  assert.equal(betterSize(product('rice5'))!.other.id, 'rice10');
  assert.equal(openWords(new Date('2026-12-18T19:45:00Z')), 'Closes in 15 minutes');
  assert.equal(openWords(new Date('2026-12-18T23:30:00Z')), 'Opens at 9am');
});
