import { isUuid, pictureType, withoutPlace } from '../_shared/check.ts';
import { admin, reply, serve, shopper } from '../_shared/http.ts';

const MAX = 3 * 1024 * 1024;

// Takes one photo for a return. The bucket is private and only this function can write to it.
serve('return-photo', async (req) => {
  const me = await shopper(req);
  if (!me) return reply(req, 401, { message: 'Sign in and confirm your email first.' });
  const id = new URL(req.url).searchParams.get('return');
  if (!isUuid(id)) return reply(req, 400, { message: 'That return cannot be read.' });
  if (Number(req.headers.get('content-length') ?? 0) > MAX) return reply(req, 413, { message: 'Use a photo smaller than 3 MB.' });

  const db = admin();
  const { error: slow } = await db.rpc('hit_limit', { p_key: `photo:${me.id}`, p_max: 20, p_seconds: 3600 });
  if (slow) return reply(req, 429, { message: 'Too many tries. Wait a little and try again.' });

  const { data: mine } = await db.from('returns').select('id').eq('id', id).eq('user_id', me.id).eq('status', 'asked').maybeSingle();
  if (!mine) return reply(req, 404, { message: 'We cannot find that return.' });

  const bytes = new Uint8Array(await req.arrayBuffer());
  if (bytes.length > MAX) return reply(req, 413, { message: 'Use a photo smaller than 3 MB.' });
  const kind = pictureType(bytes);
  if (!kind) return reply(req, 415, { message: 'Send a JPG, PNG or WebP photo.' });

  // The path is made here. Nothing the sender typed ends up in it.
  const path = `${me.id}/${id}.${kind.ext}`;
  const { error } = await db.storage.from('return-photos').upload(path, withoutPlace(bytes), { contentType: kind.type, upsert: true });
  if (error) throw new Error('photo not saved');
  await db.rpc('return_photo_saved', { p_user: me.id, p_return: id, p_path: path });
  return reply(req, 200, { ok: true });
});
