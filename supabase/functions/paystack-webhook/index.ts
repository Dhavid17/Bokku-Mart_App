import { isUuid, signedByPaystack } from '../_shared/check.ts';
import { admin, need, reply, serve } from '../_shared/http.ts';

// Paystack calls this after a payment. Nothing is believed until the signature is checked.
serve('paystack-webhook', async (req) => {
  if (Number(req.headers.get('content-length') ?? 0) > 100_000) return reply(req, 413, {});
  const raw = await req.text();
  if (!(await signedByPaystack(raw, req.headers.get('x-paystack-signature'), need('PAYSTACK_SECRET_KEY')))) return reply(req, 401, {});

  const event = JSON.parse(raw);
  const order = event?.data?.metadata?.order;
  if (event?.event !== 'charge.success' || event.data?.status !== 'success' || !isUuid(order)) return reply(req, 200, {});
  const { data, error } = await admin().rpc('payment_confirmed', {
    p_event: `paystack.${event.data.id}`, p_order: order, p_kobo: event.data.amount, p_currency: event.data.currency,
  });
  if (error) throw new Error('payment not saved');
  if (data === 'refused') console.warn('paystack-webhook refused a payment for order', order);
  return reply(req, 200, {});
});
