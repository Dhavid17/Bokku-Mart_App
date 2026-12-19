import { product } from '@bokku/shared/catalog';
import { count, total, type Basket } from '@bokku/shared/budget';
import { listWords, naira, plural } from '@bokku/shared/money';
import { store } from '@bokku/shared/stores';
import { nextReminder, type Forecast, type Order } from './refill.ts';

export type Kind = 'orders' | 'offers' | 'refills';
export type Notice = { id: string; at: number; kind: Kind; title: string; body: string; url: string };
export type Wants = Record<Kind, boolean>;

const MIN = 60_000;
const HOUR = 60 * MIN;
const DAY = 24 * HOUR;
const LAGOS = HOUR;
const hourOf = (t: number) => ((t + LAGOS) % DAY) / HOUR;

/** Nobody is woken up for a basket. Late messages wait for 8.30 in the morning. */
export function settle(t: number): number {
  const h = hourOf(t);
  if (h >= 8.5 && h < 21) return t;
  const midnight = t - h * HOUR;
  return Math.round(midnight + (h >= 21 ? DAY : 0) + 8.5 * HOUR);
}

/** How long an alert takes to come true in pitch mode. */
export const PITCH_WAIT = MIN;

export const backNotice = (id: string, storeId: string) => ({ kind: 'offers' as const, url: `/product/${id}`, title: `${product(id).name} is back`, body: `On the shelf now at ${store(storeId).name}.` });
export const dropNotice = (id: string, price: number) => ({ kind: 'offers' as const, url: `/product/${id}`, title: `${product(id).name} is now ${naira(price)}`, body: 'You asked us to tell you at this price.' });

type Facts = {
  storeId?: string; bellFor?: Record<string, number>; drops?: Record<string, { at: number; below: number }>;
  basket: Basket; basketAt: number; orders: Order[]; forecast: Forecast[]; wants: Wants; live: boolean;
};

/** Everything worth saying next, worked out from what the app knows right now. */
export function plan(f: Facts, now: number): Notice[] {
  const out: Notice[] = [];
  const add = (n: Notice) => { if (n.at > now && f.wants[n.kind]) out.push(n); };

  // With a server, baskets and orders are watched there so messages arrive even if the app is closed for days.
  if (!f.live) {
    const n = count(f.basket);
    if (n) {
      const first = settle(f.basketAt + HOUR);
      const names = Object.keys(f.basket).slice(0, 2).map((id) => product(id).short);
      const rest = Object.keys(f.basket).length - names.length;
      add({ id: 'basket.1', at: first, kind: 'offers', url: '/basket', title: 'You left something in your basket',
        body: `${cap(rest > 0 ? `${names.join(', ')} and ${rest} more` : listWords(names))} for ${naira(total(f.basket))}. Finish in one tap.` });
      add({ id: 'basket.2', at: Math.max(settle(f.basketAt + 22 * HOUR), first + 12 * HOUR), kind: 'offers', url: '/basket',
        title: 'Your basket is still here', body: `${plural(n, 'item')} waiting for you. Doors close 9pm.` });
    }
    for (const [id, at] of Object.entries(f.bellFor ?? {})) add({ id: `back.${id}`, at: at + PITCH_WAIT, ...backNotice(id, f.storeId ?? '') });
    for (const [id, d] of Object.entries(f.drops ?? {})) add({ id: `drop.${id}`, at: d.at, ...dropNotice(id, d.below) });
    for (const o of f.orders) {
      const url = `/pass/${o.code}`;
      if (o.mode === 'aisle') {
        // Android may deliver this up to 11 minutes late, so it goes early and names no number.
        add({ id: `pass.${o.code}`, at: o.at + 15 * MIN, kind: 'orders', url, title: 'Your pass ends soon', body: 'Head to the door when you are ready.' });
      } else {
        add({ id: `pack.${o.code}`, at: o.at + MIN, kind: 'orders', url, title: 'We are packing your order', body: 'We will tell you the moment it is ready.' });
        add({ id: `ready.${o.code}`, at: o.at + 3 * MIN, kind: 'orders', url, title: 'Your shopping is ready', body: `Show code ${o.code} when you come in.` });
      }
      add({ id: `care.${o.code}`, at: settle(o.at + 20 * HOUR), kind: 'orders', url, title: 'Everything fine with your shopping?', body: 'If something is not right, return it from this trip.' });
    }
  }

  const r = nextReminder(f.forecast, now);
  if (r) {
    const cost = r.ids.reduce((s, id) => s + product(id).price * (f.forecast.find((x) => x.id === id)?.usualQty ?? 1), 0);
    add({ id: 'refill', at: r.at, kind: 'refills', url: '/refill', title: `${cap(listWords(r.ids.slice(0, 3).map((id) => product(id).short)))} should finish tomorrow`, body: `Refill for about ${naira(cost)}.` });
  }

  // Sunday at 5pm: what the week cost.
  const day = Math.floor((now + LAGOS) / DAY);
  const sunday = (day + ((7 - ((day + 4) % 7)) % 7)) * DAY - LAGOS + 17 * HOUR;
  const at = sunday > now ? sunday : sunday + 7 * DAY;
  const week = f.orders.filter((o) => o.at > at - 7 * DAY);
  if (week.length) add({ id: 'week', at, kind: 'offers', url: '/messages', title: `You spent ${naira(week.reduce((s, o) => s + o.total, 0))} this week`, body: `${plural(week.length, 'trip')}. Open the app to plan the next one.` });

  return out.sort((a, b) => a.at - b.at).slice(0, 40);
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
