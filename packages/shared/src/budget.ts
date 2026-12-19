import { product, type Product } from './catalog.ts';

export type Basket = Record<string, number>;

export const total = (b: Basket) => Object.entries(b).reduce((s, [id, q]) => s + product(id).price * q, 0);
export const count = (b: Basket) => Object.values(b).reduce((s, q) => s + q, 0);

export type Swap = { from: Product; to: Product; saves: number; fits: boolean };

/** The smallest change that brings the basket under budget, or the biggest saving if none does. */
export function suggestSwap(basket: Basket, budget: number): Swap | null {
  const over = total(basket) - budget;
  if (over <= 0) return null;
  const options: Swap[] = [];
  for (const [id, qty] of Object.entries(basket)) {
    const from = product(id);
    if (!from.swap) continue;
    const to = product(from.swap);
    const saves = (from.price - to.price) * qty;
    if (saves > 0) options.push({ from, to, saves, fits: saves >= over });
  }
  const fit = options.filter((o) => o.fits).sort((a, b) => a.saves - b.saves)[0];
  return fit ?? options.sort((a, b) => b.saves - a.saves)[0] ?? null;
}

export function applySwap(basket: Basket, s: Swap): Basket {
  const { [s.from.id]: qty = 0, ...rest } = basket;
  return { ...rest, [s.to.id]: (rest[s.to.id] ?? 0) + qty };
}

// No zero, one, I or O, so a code read out loud at the door is never misheard.
const letters = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export function passCode(random: () => number = Math.random): string {
  return Array.from({ length: 6 }, () => letters[Math.floor(random() * letters.length)]).join('');
}
