import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { product } from '@bokku/shared/catalog';
import { cheaper, dayOf, gameRounds, levelOf, pointsFor, progress, scoreOf, streakOf, taskRules, weekStart } from '@bokku/shared/rewards';

const DAY = 86_400_000;

test('the phone and the server have the same tasks', () => {
  const sql = readFileSync(new URL('../../../server/db/4_rewards.sql', import.meta.url), 'utf8');
  for (const t of taskRules) {
    const row = new RegExp(`\\('${t.id}', '([^']+)', '[^']+', '([^']+)', (\\d+), (\\d+),`).exec(sql);
    assert.ok(row, t.id);
    assert.deepEqual([row[1], row[2], Number(row[3]), Number(row[4])], [t.title, t.measure, t.goal, t.points], t.id);
  }
});

test('weeks start on Monday in Lagos', () => {
  // Monday 21 December 2026, 00:30 in Lagos is still Sunday in London.
  const mon = Date.UTC(2026, 11, 20, 23, 30);
  assert.equal(dayOf(weekStart(mon)), '2026-12-21');
  assert.equal(dayOf(weekStart(mon - 2 * 3_600_000)), '2026-12-14');
});

test('levels and points', () => {
  assert.deepEqual([levelOf(0), levelOf(1999), levelOf(2000), levelOf(6000)], ['Blue', 'Blue', 'Silver', 'Gold']);
  assert.deepEqual([pointsFor(3050, 'Blue'), pointsFor(3050, 'Silver'), pointsFor(3050, 'Gold')], [30, 45, 61]);
});

test('task progress counts only this week and only paid trips', () => {
  const now = Date.UTC(2026, 11, 24, 12);
  const trips = [
    { at: now - DAY, total: 20000, mode: 'collect' as const, lines: [{ id: 'bread', qty: 1 }, { id: 'tea', qty: 1 }] },
    { at: now - 9 * DAY, total: 90000, mode: 'aisle' as const, lines: [{ id: 'soap', qty: 1 }] },
    { at: now, total: 9000, mode: 'aisle' as const, status: 'awaiting_payment', lines: [] },
  ];
  assert.equal(progress('trips', trips, [], now), 1);
  assert.equal(progress('spend', trips, [], now), 20000);
  assert.equal(progress('collect', trips, [], now), 1);
  assert.equal(progress('aisles', trips, [], now), 2);
  assert.equal(progress('game days', trips, ['2026-12-23', '2026-12-24', '2026-12-10'], now), 2);
});

test('the game: five fair pairs, fixed for the day, scored fairly', () => {
  const r = gameRounds('2026-12-23');
  assert.equal(r.length, 5);
  assert.deepEqual(r, gameRounds('2026-12-23'));
  assert.notDeepEqual(r, gameRounds('2026-12-24'));
  for (const [a, b] of r) assert.notEqual(product(a).price, product(b).price);
  const right = cheaper(r, (id) => product(id).price);
  assert.deepEqual(scoreOf(right, right), { score: 5, points: 30 });
  assert.deepEqual(scoreOf(['x', ...right.slice(1)], right), { score: 4, points: 16 });
});

test('streaks', () => {
  const now = Date.UTC(2026, 11, 24, 12);
  assert.equal(streakOf(['2026-12-22', '2026-12-23'], now), 2, 'today not played yet still keeps it');
  assert.equal(streakOf(['2026-12-22', '2026-12-23', '2026-12-24'], now), 3);
  assert.equal(streakOf(['2026-12-21'], now), 0);
});
