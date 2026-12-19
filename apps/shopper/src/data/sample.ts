import type { Order } from '../lib/refill.ts';
import { product } from '@bokku/shared/catalog';
import { live } from '@bokku/shared/server';

// Past trips so a fresh install has something to learn from. Dated back from today.
// Off by itself once a real server is connected.
export const useSampleHistory = !live;

const trips: [number, [string, number][]][] = [
  [31, [['bread', 1], ['eggs', 1], ['sugar', 1], ['milkpowder', 1], ['detergent', 1], ['rice5', 1]]],
  [23, [['bread', 2], ['tea', 1], ['oil1', 1], ['milkpowder', 1]]],
  [17, [['bread', 1], ['eggs', 1], ['sugar', 1], ['tomato', 3]]],
  [14, [['milkpowder', 1], ['tissue', 1]]],
  [13, [['bread', 2]]],
  [6, [['bread', 1], ['rice5', 1], ['oil1', 1], ['detergent', 1]]],
  [3, [['bread', 1], ['sugar', 1], ['tea', 1], ['tissue', 1]]],
  [2, [['tomato', 3]]],
];

export function sampleOrders(now: number): Order[] {
  if (!useSampleHistory) return [];
  return trips.map(([ago, rows], i) => {
    const lines = rows.map(([id, qty]) => ({ id, qty }));
    return {
      code: ['KETU4A', 'BRD7XQ', 'H3MWRN', 'VT6PLK', 'L5ZBNA', 'C9DYEA', 'Q2GSHM', 'RW8UFN'][i],
      at: now - ago * 86_400_000,
      storeId: 'ketu',
      mode: 'aisle',
      lines,
      total: lines.reduce((s, l) => s + product(l.id).price * l.qty, 0),
    };
  });
}
