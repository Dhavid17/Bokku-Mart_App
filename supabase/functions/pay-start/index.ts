import { isUuid } from '../_shared/check.ts';
import { admin, need, reply, serve, shopper } from '../_shared/http.ts';

// Starts a payment for an order the shopper already placed. The amount comes from the database.
serve('pay-start', async (req) => {
  const me = await shopper(req);
  if (!me) return reply(req, 401, { message: 'Sign in and confirm your email first.' });
  const body = await req.json().catch(() => null);
  if (!isUuid(body?.order)) return reply(req, 400, { message: 'That order cannot be read.' });

  const db = admin();
  const { error: slow } = await db.rpc('hit_limit', { p_key: `pay:${me.id}`, p_max: 20, p_seconds: 3600 });
  if (slow) return reply(req, 429, { message: 'Too many tries. Wait a little and try again.' });

  const { data: order } = await db.from('orders').select('id, total, status').eq('id', body.order).eq('user_id', me.id).maybeSingle();
  if (!order) return reply(req, 404, { message: 'We cannot find that order.' });
  if (order.status !== 'awaiting_payment') return reply(req, 409, { message: 'This order is already paid.' });

  const r = await fetch('https://api.paystack.co/transaction/initialize', {
    method: 'POST',
    headers: { authorization: `Bearer ${need('PAYSTACK_SECRET_KEY')}`, 'content-type': 'application/json' },
    // A fresh reference each time lets someone try again after a failed card.
    body: JSON.stringify({
      email: me.email, amount: order.total * 100, currency: 'NGN',
      reference: `${order.id}.${Date.now()}`, metadata: { order: order.id },
    }),
    signal: AbortSignal.timeout(15_000),
  });
  const out = await r.json().catch(() => null);
  const url = out?.data?.authorization_url;
  if (!r.ok || typeof url !== 'string' || !url.startsWith('https://checkout.paystack.com/')) throw new Error(`Paystack said ${r.status}`);
  return reply(req, 200, { url });
});
