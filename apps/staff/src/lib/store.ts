import { create } from 'zustand';

import { ask, live } from '@bokku/shared/server';
import { applyPrices, product } from '@bokku/shared/catalog';
import { readPass } from '@bokku/shared/pass';
import { alertNow, canPush } from './alerts';
import { checkPitch, jobFrom, moneyBack } from './rules';
import { sampleJobs, sampleNewJob } from './sample';
import type { Check, Job, LineState, Today } from './types';

type State = {
  jobs: Job[];
  storeId: string;
  used: Record<string, number>;
  checks: { result: Check['result']; at: number }[];
  finished: string[];
  // A pass handed over by the shopper app on this same phone. Pitch mode only.
  incoming: string | null;
  learned: Record<string, string>;
  loading: boolean;
  problem: string;
  toast: { text: string; key: number } | null;
  say: (t: string) => void;
  load: () => Promise<void>;
  start: (id: string) => Promise<boolean>;
  line: (id: string, p: string, state: LineState, swap?: string) => Promise<void>;
  ready: (id: string, bags: number) => Promise<number>;
  check: (text: string) => Promise<Check>;
  stock: (p: string, gone: boolean) => Promise<void>;
  today: () => Promise<Today>;
  newPitchJob: () => Job | null;
};

// Orders hold other people's shopping, so they stay in memory and are never saved on the staff phone.
export const useStaff = create<State>()((set, get) => {
  const change = (id: string, f: (j: Job) => Job) => set((s) => ({ jobs: s.jobs.map((j) => (j.id === id ? f(j) : j)) }));
  return {
    jobs: live ? [] : sampleJobs(Date.now()),
    storeId: 'ketu',
    used: {},
    checks: [],
    finished: live ? [] : ['evap'],
    incoming: null,
    learned: {},
    loading: live,
    problem: '',
    toast: null,
    say: (text) => set({ toast: { text, key: Date.now() } }),

    load: async () => {
      if (!live) return;
      try {
        const before = get();
        const jobs = await ask<Job[]>('staff_queue');
        set({ jobs, problem: '', loading: false });
        const known = new Set(before.jobs.map((j) => j.id));
        const fresh = before.loading ? [] : jobs.filter((j) => j.status === 'paid' && !known.has(j.id));
        if (fresh.length) {
          const text = fresh.length === 1 ? `New order from ${fresh[0].who || 'a shopper'}` : `${fresh.length} new orders`;
          get().say(text);
          if (!canPush()) void alertNow('New order to pack', text);
        }
      } catch (e) { set({ problem: e instanceof Error ? e.message : 'No network', loading: false }); }
    },

    start: async (id) => {
      if (live) {
        const ok = await ask<boolean>('staff_start', { p_order: id });
        await get().load();
        return ok;
      }
      change(id, (j) => ({ ...j, status: 'packing', mine: true }));
      return true;
    },

    line: async (id, p, state, swap) => {
      const before = get().jobs;
      change(id, (j) => ({ ...j, lines: j.lines.map((l) => (l.id === p ? { ...l, state, swap: swap ?? null } : l)) }));
      try {
        if (live) await ask('staff_line', { p_order: id, p_product: p, p_state: state, p_swap: swap ?? null });
      } catch (e) { set({ jobs: before }); throw e; }
      // A gap on the shelf is news for every shopper, so the app hears about it at once.
      if (state === 'missing' || state === 'swapped') await get().stock(p, true);
    },

    ready: async (id, bags) => {
      const job = get().jobs.find((j) => j.id === id)!;
      const back = live ? await ask<number>('staff_ready', { p_order: id, p_bags: bags }) : moneyBack(job.lines);
      change(id, (j) => ({ ...j, status: 'ready', bags }));
      return back;
    },

    check: async (text) => {
      const s = get();
      const r = live ? await ask<Check>('staff_check', { p_pass: text.trim() }) : checkPitch(text, s.storeId, s.used, s.jobs, Date.now());
      const now = Date.now();
      if (r.result === 'to pack') {
        const job = jobFrom(readPass(text)!, now);
        set((x) => ({ jobs: [...x.jobs, job] }));
        return r;
      }
      set((x) => ({ checks: [{ result: r.result, at: now }, ...x.checks].slice(0, 200) }));
      if (!live && r.result === 'ok') {
        const code = /^PITCH1\.([^.]+)/.exec(text.trim())?.[1] ?? text.trim().toUpperCase();
        set((x) => ({ used: { ...x.used, [code]: now }, jobs: x.jobs.filter((j) => j.code !== code) }));
      } else if (live) void get().load();
      return r;
    },

    stock: async (p, gone) => {
      if (live) await ask('staff_stock', { p_product: p, p_level: gone ? 'none' : 'plenty' });
      set((s) => ({ finished: gone ? [...new Set([...s.finished, p])] : s.finished.filter((x) => x !== p) }));
    },

    today: async () => {
      if (live) {
        const t = await ask<Today>('manager_today');
        applyPrices(Object.entries(t.prices ?? {}).map(([id, price]) => ({ id, price })));
        return t;
      }
      const s = get();
      return {
        sales: 486_300 + s.jobs.reduce((t, j) => t + j.lines.reduce((u, l) => u + product(l.id).price * l.qty, 0), 0),
        orders: 41 + s.jobs.length, packMinutes: 9, passes: 58 + s.checks.length,
        stopped: 2 + s.checks.filter((c) => c.result !== 'ok').length, finished: s.finished,
        returns: [{ id: 'r1', product: 'bread', qty: 1, reason: 'spoilt', amount: product('bread').price }],
        walletPaid: 12, givenBack: 4_350, prices: {},
        packers: [{ name: 'Tunde', orders: 14, minutes: 8 }, { name: 'Grace', orders: 11, minutes: 10 }, { name: 'You', orders: s.jobs.filter((j) => j.status === 'ready').length, minutes: 9 }],
      };
    },

    newPitchJob: () => {
      if (live || get().jobs.some((j) => j.id === 'new')) return null;
      const j = sampleNewJob(Date.now());
      set((s) => ({ jobs: [...s.jobs, j] }));
      return j;
    },
  };
});
