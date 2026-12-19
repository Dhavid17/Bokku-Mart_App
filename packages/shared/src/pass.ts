import { maybeProduct } from './catalog.ts';

export type PassLine = { id: string; qty: number };
export type PitchPass = { code: string; storeId: string; mode: 'aisle' | 'collect'; at: number; lines: PassLine[] };

// Pitch mode only. The two apps have no server to share, so the code itself carries the trip.
// It proves nothing. The live app shows a random token that only the server can recognise.
const HEAD = 'PITCH1';

export function writePass(p: PitchPass): string {
  return [HEAD, p.code, p.storeId, p.mode === 'aisle' ? 'A' : 'C', Math.round(p.at / 1000).toString(36), p.lines.map((l) => `${l.id}:${l.qty}`).join(',')].join('.');
}

export function readPass(text: string): PitchPass | null {
  if (text.length > 1200) return null;
  const m = /^PITCH1\.([A-HJ-NP-Z2-9]{6})\.([a-z0-9]{2,20})\.([AC])\.([0-9a-z]{4,9})\.([a-z0-9:,]+)$/.exec(text.trim());
  if (!m) return null;
  const lines: PassLine[] = [];
  for (const part of m[5].split(',')) {
    const [id, q] = part.split(':');
    const qty = Number(q);
    if (!maybeProduct(id) || !Number.isInteger(qty) || qty < 1 || qty > 99) return null;
    lines.push({ id, qty });
  }
  return { code: m[1], storeId: m[2], mode: m[3] === 'A' ? 'aisle' : 'collect', at: parseInt(m[4], 36) * 1000, lines };
}

export const PASS_LASTS = 30 * 60_000;

/** Every big trip and about one in four small ones gets a quick look at three items. */
export function itemsToCheck(code: string, total: number, lines: PassLine[]): PassLine[] {
  const n = [...code].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7);
  if (total < 20_000 && n % 4) return [];
  return [...lines].sort((a, b) => ((n ^ a.id.length * 97 ^ a.id.charCodeAt(0)) % 101) - ((n ^ b.id.length * 97 ^ b.id.charCodeAt(0)) % 101)).slice(0, 3);
}
