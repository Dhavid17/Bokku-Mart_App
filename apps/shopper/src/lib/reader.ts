import { products, type Product } from '@bokku/shared/catalog';

export type Read = { text: string; qty: number; product: Product | null };

const numbers: Record<string, number> = {
  a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, dozen: 12,
};
const filler = new Set(['of', 'the', 'some', 'and', 'please', 'pls', 'pack', 'packs', 'packet', 'packets', 'bag', 'bags', 'x', 'small', 'pcs', 'pieces', 'tins', 'bottle', 'bottles', 'sachet', 'sachets', 'abeg', 'need', 'buy', 'i', 'want', 'get', 'me']);

function near(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 4 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && a[i] === b[i]) i++;
  const restA = a.slice(i);
  const restB = b.slice(i);
  return restA.slice(1) === restB || restA === restB.slice(1) || restA.slice(1) === restB.slice(1) ||
    (restA[0] === restB[1] && restA[1] === restB[0] && restA.slice(2) === restB.slice(2));
}

const sizeKey = (n: number, unit: string) => {
  const u = unit.toLowerCase();
  if (u.startsWith('kg') || u.startsWith('kilo')) return `${n}kg`;
  if (u === 'g' || u.startsWith('gram')) return `${n / 1000}kg`;
  if (u === 'ml') return `${n / 1000}litre`;
  if (u === 'cl') return `${n / 100}litre`;
  return `${n}litre`;
};

function readOne(text: string): Read {
  let rest = text.toLowerCase().replace(/[^\p{L}\p{N}.\s]/gu, ' ');
  let size: string | null = null;
  rest = rest.replace(/(\d+(?:\.\d+)?)\s*(kg|kilos?|grams?|g|ml|cl|litres?|liters?|l)\b/u, (_, n, u) => {
    size = sizeKey(Number(n), u);
    return ' ';
  });
  let qty = 1;
  let counted = false;
  const terms: string[] = [];
  for (const raw of rest.split(/\s+/).filter(Boolean)) {
    const w = raw.replace(/^x(\d+)$/, '$1').replace(/^(\d+)x$/, '$1');
    const n = /^\d+$/.test(w) ? Number(w) : numbers[w];
    if (n !== undefined) {
      if (!counted && n > 0) { qty = Math.min(99, n); counted = true; }
      continue;
    }
    if (!filler.has(w)) terms.push(w);
  }

  let best: Product | null = null;
  let top = 0;
  for (const p of products) {
    let score = 0;
    for (const t of terms) {
      if (p.words.includes(t)) score += 3;
      else if (p.words.some((w) => near(w, t))) score += 2;
      else if (t.length >= 3 && p.words.some((w) => w.startsWith(t))) score += 1.5;
      else score -= 0.5;
    }
    if (score > 0 && size) score += `${p.amount}${p.unit}` === size ? 2 : 0;
    // On a tie the first listed size wins, which is the everyday one.
    if (score > top) { top = score; best = p; }
  }
  return { text: text.trim(), qty, product: top >= 1.5 ? best : null };
}

/** Reads a typed or pasted list such as "2 bread, crate of eggs and 5kg rice". */
export function readList(input: string): Read[] {
  return input
    .split(/[,;\n+]|\band\b/iu)
    .map((s) => s.replace(/^\s*(?:\d+[.)]\s+|[*\u2022\-]\s*)/u, '').trim())
    .filter(Boolean)
    .map(readOne);
}

/** Plain search over the range, best match first. */
export function search(q: string): Product[] {
  const terms = q.toLowerCase().split(/\s+/).filter(Boolean);
  if (!terms.length) return [];
  return products
    .map((p) => {
      const pool = [...p.words, ...p.name.toLowerCase().split(/\W+/), ...p.size.toLowerCase().split(' ')];
      let s = 0;
      for (const t of terms) {
        if (pool.includes(t)) s += 3;
        else if (pool.some((w) => w.startsWith(t))) s += 2;
        else if (pool.some((w) => near(w, t))) s += 1;
        else return { p, s: 0 };
      }
      return { p, s };
    })
    .filter((r) => r.s > 0)
    .sort((a, b) => b.s - a.s)
    .map((r) => r.p);
}

/** A basket as plain text for WhatsApp. The same reader turns it back into a basket. */
export const writeList = (b: Record<string, number>) =>
  Object.entries(b).map(([id, q]) => { const p = products.find((x) => x.id === id)!; return `${q} ${p.short} ${p.size.toLowerCase()}`; }).join('\n');
