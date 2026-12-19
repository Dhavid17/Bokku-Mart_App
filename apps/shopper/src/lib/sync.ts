import type { Level } from '@bokku/shared/catalog';
import { ask, live, server } from '@bokku/shared/server';
import { useApp } from '@/state/store';
import type { Order } from './refill';

/** Today's prices and what is finished at the chosen store. Works without an account. */
export async function loadShelves(): Promise<void> {
  if (!server) return;
  const store = useApp.getState().storeId;
  const [a, b] = await Promise.all([
    server.from('products').select('id, price'),
    server.from('stock').select('product_id, level').eq('store_id', store).neq('level', 'plenty'),
  ]);
  if (a.data && b.data) useApp.getState().feed(a.data, Object.fromEntries(b.data.map((r) => [r.product_id, r.level as Level])));
}

/** The shopper's own trips. The database returns nobody else's, whatever is asked. */
export async function loadOrders(): Promise<void> {
  if (!server || !(await server.auth.getSession()).data.session) return;
  const { data } = await server
    .from('orders')
    .select('id, store_id, mode, status, total, give_back, if_missing, created_at, paid_at, order_lines(product_id, qty), passes(code, token)')
    .neq('status', 'cancelled').order('created_at', { ascending: false }).limit(60);
  if (!data) return;
  const orders = data.map((o: any): Order => {
    const pass = Array.isArray(o.passes) ? o.passes[0] : o.passes;
    return {
      id: o.id, code: pass?.code ?? o.id, token: pass?.token, status: o.status, ifMissing: o.if_missing, giveBack: o.give_back,
      at: Date.parse(o.paid_at ?? o.created_at), storeId: o.store_id, mode: o.mode, total: o.total,
      lines: o.order_lines.map((l: any) => ({ id: l.product_id, qty: l.qty })),
    };
  });
  useApp.setState({ orders: orders.reverse() });
}

/** Places the order, then opens Paystack's own page. Card details never touch this app. */
export async function payLive(mode: Order['mode'], key: string): Promise<{ id: string; url: string }> {
  const s = useApp.getState();
  const rows = await ask<{ id: string; total: number }[]>('place_order', {
    p_key: key, p_store: s.storeId, p_mode: mode, p_if_missing: s.ifMissing,
    p_lines: Object.entries(s.basket).map(([id, qty]) => ({ id, qty })),
  });
  const { data, error } = await server!.functions.invoke('pay-start', { body: { order: rows[0].id } });
  const url = data?.url;
  if (error || typeof url !== 'string' || !url.startsWith('https://checkout.paystack.com/')) throw new Error('Payment could not start. Try again.');
  return { id: rows[0].id, url };
}

let timer: ReturnType<typeof setTimeout> | undefined;
/** Saves the basket a moment after the last change, so the server can remind people who leave it. */
export function saveBasketSoon(): void {
  if (!live) return;
  clearTimeout(timer);
  timer = setTimeout(async () => {
    if (!(await server!.auth.getSession()).data.session) return;
    const s = useApp.getState();
    await ask('save_basket', { p_store: s.storeId, p_lines: Object.entries(s.basket).map(([id, qty]) => ({ id, qty })) }).catch(() => {});
  }, 4000);
}

export async function signOut(): Promise<void> {
  await server?.auth.signOut();
  // Leave nothing personal behind on a shared phone.
  useApp.setState({ orders: [], inbox: [], planned: [], basket: {}, returns: [], watches: {}, bellFor: {}, rules: {}, name: '' });
}
