import type { Level } from '@bokku/shared/catalog';
import { account, ask, live, payFor } from '@bokku/shared/server';
import { useApp } from '@/state/store';
import { canPush, tell } from './notices';
import { loadRewards } from './rewards';
import type { Order } from './refill';

/** Today's prices and what is finished at the chosen store. Works without an account. */
export async function loadShelves(): Promise<void> {
  if (!live) return;
  try {
    const r = await ask<{ prices: { id: string; price: number }[]; stock: Record<string, Level>; practice: boolean }>('shelves', { p_store: useApp.getState().storeId });
    useApp.getState().feed(r.prices, r.stock);
    useApp.setState({ practice: r.practice });
  } catch { /* Keeps the last prices it had. The server sets the real ones at payment. */ }
}

/** The shopper's own trips. The database returns nobody else's, whatever is asked. */
export async function loadOrders(): Promise<void> {
  if (!live || !(await account.signedIn())) return;
  try {
    const rows = await ask<(Omit<Order, 'code' | 'token'> & Record<'code' | 'token', string | null>)[]>('my_orders');
    useApp.setState({ orders: rows.filter((o) => o.status !== 'awaiting_payment').map((o): Order => ({ ...o, code: o.code ?? o.id!, token: o.token ?? undefined })) });
  } catch { /* Tried again the next time the app opens. */ }
}

export type News = { id: number; kind: string; title: string; body: string; url: string; at: number; read: boolean };

let newest: number | null = null;
/** Shows order news that arrived while the app is open, for phones the server cannot push to yet. */
export async function loadNews(): Promise<void> {
  if (!live || !(await account.signedIn())) return;
  const rows = await ask<News[]>('my_messages', { p_read: false }).catch(() => null);
  if (!rows) return;
  const fresh = newest === null ? rows.filter((n) => !n.read && n.at > Date.now() - 5 * 60_000) : rows.filter((n) => n.id > newest!);
  newest = Math.max(newest ?? 0, ...rows.map((n) => n.id));
  for (const n of fresh.reverse()) {
    if (!canPush()) await tell({ title: n.title, body: n.body, url: n.url, kind: n.kind === 'order' ? 'orders' : 'offers' });
    if (n.kind === 'order') void loadOrders();
  }
}

/** Places the order, then gets the address of Paystack's own page. Card details never touch this app. */
export async function payLive(mode: Order['mode'], key: string, wallet = false): Promise<{ id: string; url?: string }> {
  const s = useApp.getState();
  const { id } = await ask<{ id: string; total: number }>('place_order', {
    p_key: key, p_store: s.storeId, p_mode: mode, p_if_missing: s.ifMissing,
    p_lines: Object.entries(s.basket).map(([id, qty]) => ({ id, qty })),
  });
  if (wallet) { await ask('pay_with_wallet', { p_order: id }); void loadRewards(); return { id }; }
  const r = await payFor(id);
  if (r.paid) return { id };
  if (!r.url?.startsWith('https://checkout.paystack.com/')) throw new Error('Payment could not start. Try again.');
  return { id, url: r.url };
}

let timer: ReturnType<typeof setTimeout> | undefined;
/** Saves the basket a moment after the last change, so the server can remind people who leave it. */
export function saveBasketSoon(): void {
  if (!live) return;
  clearTimeout(timer);
  timer = setTimeout(async () => {
    if (!(await account.signedIn())) return;
    const s = useApp.getState();
    await ask('save_basket', { p_store: s.storeId, p_lines: Object.entries(s.basket).map(([id, qty]) => ({ id, qty })) }).catch(() => {});
  }, 4000);
}

export async function signOut(): Promise<void> {
  await account.signOut();
  newest = null;
  useApp.setState({ rewards: null });
  // Leave nothing personal behind on a shared phone.
  useApp.setState({ orders: [], inbox: [], planned: [], basket: {}, returns: [], watches: {}, bellFor: {}, rules: {}, name: '' });
}
