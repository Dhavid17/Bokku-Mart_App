// The wallet, points, tasks and Cheaper Pick. Live, the server decides everything. In pitch mode the phone plays its part.
import * as WebBrowser from 'expo-web-browser';
import { useMemo } from 'react';

import { product } from '@bokku/shared/catalog';
import { naira } from '@bokku/shared/money';
import { account, ask, live, topUp } from '@bokku/shared/server';
import {
  POINTS_STEP, TOPUP, cheaper, dayOf, gameRounds, levelOf, nextLevel, progress, scoreOf, streakOf, taskRules, weekKey, type Rewards,
} from '@bokku/shared/rewards';
import { pitchBalance, pitchEarned, pitchPoints, useApp } from '@/state/store';

export type Game = { rounds: [string, string][]; played: boolean; picks: string[] | null; answers: string[] | null; score: number | null };

/** Fetches the live numbers. Does nothing in pitch mode, where they are worked out on the phone. */
export async function loadRewards(): Promise<Rewards | null> {
  if (!live || !(await account.signedIn())) return null;
  const r = await ask<Rewards>('my_rewards').catch(() => null);
  if (r) useApp.setState({ rewards: r });
  return r;
}

export function useRewards(): Rewards | null {
  const s = useApp();
  return useMemo(() => {
    if (live) return s.rewards;
    const now = Date.now();
    const earned = pitchEarned(s.pointsLog, now);
    const level = levelOf(earned);
    const days = Object.keys(s.plays);
    const wk = weekKey(now);
    return {
      balance: s.wallet.reduce((t, m) => t + m.amount, 0),
      points: s.pointsLog.reduce((t, m) => t + m.amount, 0),
      earned, level, next: nextLevel(level),
      streak: streakOf(days, now),
      playedToday: !!s.plays[dayOf(now)],
      money: s.wallet, pointsLog: s.pointsLog,
      tasks: taskRules.map(({ measure, ...t }) => ({
        ...t, progress: Math.min(t.goal, progress(measure, s.orders, days, now)), claimed: s.claimed.includes(`${t.id}:${wk}`),
      })),
    };
  }, [s.rewards, s.wallet, s.pointsLog, s.plays, s.claimed, s.orders]);
}

/** Adds money to the wallet. Returns words to show the shopper. */
export async function addMoney(amount: number): Promise<string> {
  if (!Number.isInteger(amount) || amount < TOPUP.min || amount > TOPUP.max) return `Add between ${naira(TOPUP.min)} and ${naira(TOPUP.max)} at a time.`;
  if (!live) {
    if (pitchBalance() + amount > TOPUP.hold) return `A wallet can hold up to ${naira(TOPUP.hold)}.`;
    useApp.getState().moveMoney(amount, 'topup', 'Practice money');
    return `${naira(amount)} is in your wallet`;
  }
  const before = useApp.getState().rewards?.balance ?? 0;
  const r = await topUp(amount);
  if (r.url) await WebBrowser.openBrowserAsync(r.url);
  // Paystack tells the server, not this phone, so look until the money shows.
  for (let i = 0; i < 8; i++) {
    const now = await loadRewards();
    if (now && now.balance > before) return `${naira(now.balance - before)} is in your wallet`;
    await new Promise((f) => setTimeout(f, 2000));
  }
  return 'Not confirmed yet. If you paid, the money will show here in a minute.';
}

export async function claim(id: string): Promise<number> {
  if (live) { const n = await ask<number>('claim_task', { p_task: id }); await loadRewards(); return n; }
  const t = taskRules.find((x) => x.id === id)!;
  const s = useApp.getState();
  s.givePoints(t.points, 'task', t.title);
  useApp.setState({ claimed: [...s.claimed, `${id}:${weekKey(Date.now())}`] });
  return t.points;
}

/** Turns points into wallet money, 500 at a time. */
export async function redeem(blocks: number): Promise<number> {
  if (live) { const n = await ask<number>('redeem_points', { p_blocks: blocks }); await loadRewards(); return n; }
  const n = blocks * POINTS_STEP;
  if (pitchPoints() < n) throw new Error(`You need ${n} points for that.`);
  const s = useApp.getState();
  s.givePoints(-n, 'to wallet', 'Turned into wallet money');
  s.moveMoney(n, 'points', `${n} points`);
  return n;
}

const price = (id: string) => product(id).price;

export async function gameToday(): Promise<Game> {
  if (live) return ask<Game>('game_today');
  const day = dayOf(Date.now());
  const rounds = gameRounds(day);
  const p = useApp.getState().plays[day];
  return { rounds, played: !!p, picks: p?.picks ?? null, answers: p ? cheaper(rounds, price) : null, score: p?.score ?? null };
}

export async function playGame(picks: string[]): Promise<{ score: number; points: number; answers: string[] }> {
  if (live) { const r = await ask<{ score: number; points: number; answers: string[] }>('game_play', { p_picks: picks }); void loadRewards(); return r; }
  const day = dayOf(Date.now());
  const s = useApp.getState();
  if (s.plays[day]) throw new Error('You played today. Come back tomorrow.');
  const answers = cheaper(gameRounds(day), price);
  const r = scoreOf(picks, answers);
  useApp.setState({ plays: { ...s.plays, [day]: { picks, score: r.score } } });
  if (r.points) s.givePoints(r.points, 'game', `Cheaper Pick, ${r.score} of 5`);
  return { ...r, answers };
}
