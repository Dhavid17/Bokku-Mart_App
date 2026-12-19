import { same } from '../_shared/check.ts';
import { admin, need, reply, serve } from '../_shared/http.ts';

// Called by the database clock every minute. Sends waiting messages to phones.
serve('push', async (req) => {
  if (!same(req.headers.get('x-cron-secret') ?? '', need('CRON_SECRET'))) return reply(req, 401, {});
  const db = admin();
  const { data: due, error } = await db.rpc('take_pushes', { p_max: 500 });
  if (error) throw new Error('could not read messages');
  const gone: string[] = [];
  const list = due ?? [];
  for (let i = 0; i < list.length; i += 100) {
    const part = list.slice(i, i + 100);
    const r = await fetch('https://exp.host/--/api/v2/push/send', {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${need('EXPO_ACCESS_TOKEN')}` },
      body: JSON.stringify(part.map((m: Record<string, string>) => ({
        to: m.token, title: m.title, body: m.body, data: { url: m.url }, channelId: m.kind === 'order' || m.kind === 'staff' ? 'orders' : 'refill',
      }))),
      signal: AbortSignal.timeout(15_000),
    });
    const out = await r.json().catch(() => null);
    (out?.data ?? []).forEach((t: { details?: { error?: string } }, k: number) => {
      if (t?.details?.error === 'DeviceNotRegistered') gone.push(part[k].token);
    });
  }
  if (gone.length) await db.rpc('drop_push_tokens', { p_tokens: gone });
  return reply(req, 200, { sent: list.length - gone.length });
});
