// Points, levels, weekly tasks and the daily game. The server has its own copy of these rules in
// server/db/4_rewards.sql, and decides for real. This copy drives pitch mode and the screens.
import { maybeProduct, products } from './catalog.ts';

export type Move = { amount: number; kind: string; note: string; at: number };
export type Measure = 'trips' | 'collect' | 'aisles' | 'spend' | 'game days';
export type TaskRule = { id: string; title: string; note: string; measure: Measure; goal: number; points: number };
export type Task = Omit<TaskRule, 'measure'> & { progress: number; claimed: boolean };
export type Level = 'Blue' | 'Silver' | 'Gold';
export type Rewards = {
  balance: number; points: number; earned: number; level: Level; next: number | null;
  streak: number; playedToday: boolean; money: Move[]; pointsLog: Move[]; tasks: Task[];
};
type Trip = { at: number; total: number; mode: 'aisle' | 'collect'; status?: string; lines: { id: string; qty: number }[] };

export const taskRules: TaskRule[] = [
  { id: 'twice', title: 'Shop twice this week', note: 'Any two paid trips, in the aisle or packed for you.', measure: 'trips', goal: 2, points: 60 },
  { id: 'packed', title: 'Let us pack it once', note: 'Pay for one order with Pack it for me.', measure: 'collect', goal: 1, points: 40 },
  { id: 'aisles', title: 'Visit four aisles', note: 'Buy from four different aisles this week.', measure: 'aisles', goal: 4, points: 40 },
  { id: 'game', title: 'Play Cheaper Pick on three days', note: 'One game a day. Every day you play counts.', measure: 'game days', goal: 3, points: 30 },
  { id: 'big', title: 'Spend ₦25,000 this week', note: 'Add up every paid trip this week.', measure: 'spend', goal: 25000, points: 120 },
];

export const POINTS_STEP = 500;
export const TOPUP = { min: 500, max: 100_000, hold: 300_000 } as const;

export const levelOf = (earned: number): Level => (earned >= 6000 ? 'Gold' : earned >= 2000 ? 'Silver' : 'Blue');
export const nextLevel = (l: Level): number | null => (l === 'Blue' ? 2000 : l === 'Silver' ? 6000 : null);
export const perks: Record<Level, string> = {
  Blue: 'One point for every ₦100 you spend.',
  Silver: 'Half as many points again on every trip.',
  Gold: 'Double points on every trip.',
};
/** One point for every ₦100. Silver gets half as much again, Gold double. */
export const pointsFor = (total: number, l: Level) => Math.floor((total / 100) * (l === 'Gold' ? 2 : l === 'Silver' ? 1.5 : 1));

const LAGOS = 3_600_000;
/** The day in Lagos, as 2026-12-23. */
export const dayOf = (t: number) => new Date(t + LAGOS).toISOString().slice(0, 10);
/** Monday 00:00 in Lagos, as a moment. */
export function weekStart(t: number): number {
  const d = new Date(t + LAGOS);
  const back = (d.getUTCDay() + 6) % 7;
  return Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() - back) - LAGOS;
}
export const weekKey = (t: number) => dayOf(weekStart(t));

export function progress(measure: Measure, trips: Trip[], playDays: string[], now: number): number {
  const since = weekStart(now);
  const mine = trips.filter((o) => o.at >= since && o.status !== 'awaiting_payment' && o.status !== 'cancelled');
  if (measure === 'trips') return mine.length;
  if (measure === 'collect') return mine.filter((o) => o.mode === 'collect').length;
  if (measure === 'spend') return mine.reduce((s, o) => s + o.total, 0);
  if (measure === 'aisles') return new Set(mine.flatMap((o) => o.lines.map((l) => maybeProduct(l.id)?.aisle).filter(Boolean))).size;
  return playDays.filter((d) => d >= dayOf(since)).length;
}

/** Days in a row with a game, counting today only once it is played. */
export function streakOf(playDays: string[], now: number): number {
  const set = new Set(playDays);
  let t = set.has(dayOf(now)) ? now : now - 86_400_000;
  let n = 0;
  while (set.has(dayOf(t))) { n++; t -= 86_400_000; }
  return n;
}

// Cheaper Pick: five pairs a day, the same for everyone on this phone that day.
function hash(s: string): number {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}
export function gameRounds(day: string): [string, string][] {
  const order = [...products].sort((a, b) => hash(day + a.id) - hash(day + b.id));
  const out: [string, string][] = [];
  for (let i = 0; i + 1 < order.length && out.length < 5; i += 2) {
    if (order[i].price !== order[i + 1].price) out.push([order[i].id, order[i + 1].id]);
  }
  return out;
}
export const cheaper = (rounds: [string, string][], price: (id: string) => number) =>
  rounds.map(([a, b]) => (price(a) < price(b) ? a : b));
export function scoreOf(picks: string[], answers: string[]) {
  const score = answers.filter((a, i) => picks[i] === a).length;
  return { score, points: score * 4 + (score === 5 ? 10 : 0) };
}
