export type Line = { id: string; qty: number };
export type Order = { id?: string; token?: string; status?: string; ifMissing?: 'swap' | 'refund'; giveBack?: number; code: string; at: number; storeId: string; lines: Line[]; total: number; mode: 'aisle' | 'collect' };
export type RefillRule = { everyDays?: number; off?: boolean };

export type Forecast = {
  id: string;
  daysLeft: number;
  everyDays: number;
  share: number;
  usualQty: number;
  runsOutAt: number;
  bought: number;
};

const DAY = 86_400_000;

function middle(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/**
 * Works out how long one unit of each product lasts in this home.
 * Everything bought before the latest trip is taken as used by that trip,
 * so pace = days between first and latest trip, divided by units used.
 */
export function forecast(orders: Order[], rules: Record<string, RefillRule>, now: number): Forecast[] {
  const buys = new Map<string, { at: number; qty: number }[]>();
  for (const o of [...orders].sort((a, b) => a.at - b.at)) {
    for (const l of o.lines) {
      const list = buys.get(l.id) ?? [];
      const last = list[list.length - 1];
      if (last && o.at - last.at < DAY / 2) last.qty += l.qty;
      else list.push({ at: o.at, qty: l.qty });
      buys.set(l.id, list);
    }
  }

  const out: Forecast[] = [];
  for (const [id, list] of buys) {
    const rule = rules[id] ?? {};
    if (rule.off) continue;
    const last = list[list.length - 1];
    let perUnit: number;
    const usualQty = Math.max(1, Math.round(middle(list.map((b) => b.qty))));
    if (rule.everyDays) perUnit = rule.everyDays / usualQty;
    else if (list.length >= 2) {
      const used = list.slice(0, -1).reduce((s, b) => s + b.qty, 0);
      perUnit = (last.at - list[0].at) / DAY / used;
    } else continue;

    const span = Math.max(1, perUnit * last.qty);
    const runsOutAt = last.at + span * DAY;
    const left = (runsOutAt - now) / DAY;
    out.push({
      id,
      daysLeft: Math.ceil(left) || 0,
      everyDays: Math.max(1, Math.round(perUnit * usualQty)),
      share: Math.min(1, Math.max(0, left / span)),
      usualQty,
      runsOutAt,
      bought: list.length,
    });
  }
  return out.sort((a, b) => a.runsOutAt - b.runsOutAt);
}

export const LOW_DAYS = 2;
export const isLow = (f: Forecast) => f.daysLeft <= LOW_DAYS;

// Urgency is said in words, so it never depends on seeing a colour.
export function leftWords(daysLeft: number): string {
  if (daysLeft <= 0) return 'Probably finished';
  if (daysLeft === 1) return 'Finishes tomorrow';
  if (daysLeft < 14) return `About ${daysLeft} days left`;
  return `About ${Math.round(daysLeft / 7)} weeks left`;
}

export const shortLeft = (d: number) => (d <= 0 ? 'Finished' : d === 1 ? '1 day left' : `${d} days left`);

/** 6pm Lagos time on the day before the first item runs out, or null if that has passed. */
export function nextReminder(list: Forecast[], now: number): { at: number; ids: string[] } | null {
  for (const f of list) {
    const day = new Date(f.runsOutAt - DAY);
    const at = Date.UTC(day.getUTCFullYear(), day.getUTCMonth(), day.getUTCDate(), 17);
    if (at <= now) continue;
    return { at, ids: list.filter((o) => o.runsOutAt - DAY <= at + DAY / 2).map((o) => o.id) };
  }
  return null;
}
