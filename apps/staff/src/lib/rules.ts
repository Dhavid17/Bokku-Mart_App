import { aisles, product, products, type Product } from '@bokku/shared/catalog';
import { PASS_LASTS, readPass, type PitchPass } from '@bokku/shared/pass';
import type { Check, Job, Line } from './types.ts';

const place = new Map(aisles.map((a, i) => [a.id as string, i]));

/** One walk through the shop: items sorted by aisle, finished ones last. */
export const walk = (lines: Line[]): Line[] =>
  [...lines].sort((a, b) => Number(a.state !== 'waiting') - Number(b.state !== 'waiting') || place.get(product(a.id).aisle)! - place.get(product(b.id).aisle)!);

/** Closest things from the same aisle: the same item in another size first, then by price. */
export const closest = (p: Product): Product[] =>
  products.filter((o) => o.aisle === p.aisle && o.id !== p.id)
    .sort((a, b) => Number(b.name === p.name) - Number(a.name === p.name) || Math.abs(a.price - p.price) - Math.abs(b.price - p.price)).slice(0, 3);

/** What the shopper gets back. A swap never costs them more. */
export const moneyBack = (lines: Line[]): number =>
  lines.reduce((s, l) => {
    const p = product(l.id);
    if (l.state === 'missing') return s + p.price * l.qty;
    if (l.state === 'swapped' && l.swap) return s + Math.max(0, p.price - product(l.swap).price) * l.qty;
    return s;
  }, 0);

export const waitWords = (at: number, now: number): string => {
  const m = Math.max(0, Math.floor((now - at) / 60_000));
  return m < 1 ? 'Just came in' : m >= 60 ? 'Waiting over an hour' : m >= 15 ? `Late, waiting ${m} min` : `Waiting ${m} min`;
};

export const jobFrom = (p: PitchPass, now: number): Job => ({
  id: p.code, code: p.code, status: 'paid', ifMissing: 'swap', at: Math.min(p.at, now), bags: null, who: 'New shopper', mine: false,
  lines: p.lines.map((l) => ({ ...l, state: 'waiting', swap: null })),
});

/** Pitch mode door check. The live one happens in the database. */
export function checkPitch(text: string, storeId: string, used: Record<string, number>, jobs: Job[], now: number): Check {
  const key = text.trim();
  const p = readPass(key);
  const job = jobs.find((j) => j.code === (p?.code ?? key.toUpperCase()));
  if (!p && used[key.toUpperCase()]) return { result: 'used', usedAt: used[key.toUpperCase()] };
  if (!p && !job) return { result: 'unknown' };
  const code = p?.code ?? job!.code!;
  if (p && p.storeId !== storeId) return { result: 'other store', storeId: p.storeId };
  const lines = p?.lines ?? job!.lines.filter((l) => l.state !== 'missing').map((l) => ({ id: l.state === 'swapped' ? l.swap! : l.id, qty: l.qty }));
  const about = { mode: p?.mode ?? 'collect' as const, bags: job?.bags ?? null, lines, total: lines.reduce((s, l) => s + product(l.id).price * l.qty, 0) };
  if (used[code]) return { result: 'used', usedAt: used[code], ...about };
  // An order this phone has not seen yet. It goes on the packing list first.
  if (p?.mode === 'collect' && !job) return { result: 'to pack', ...about };
  if (about.mode === 'aisle' && p && now - p.at > PASS_LASTS) return { result: 'expired', ...about };
  if (job && job.status !== 'ready') return { result: 'not ready', ...about };
  return { result: 'ok', ...about };
}
