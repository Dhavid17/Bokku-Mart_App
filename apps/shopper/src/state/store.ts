import AsyncStorage from '@react-native-async-storage/async-storage';
import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

import { applyPrices, maybeProduct, product, type Level } from '@bokku/shared/catalog';
import { sampleOrders } from '@/data/sample';
import { live } from '@bokku/shared/server';
import { applySwap, count, passCode, total, type Basket, type Swap } from '@bokku/shared/budget';
import { backNotice, dropNotice, PITCH_WAIT, type Notice, type Wants } from '@/lib/plan';
import { forecast, isLow, type Forecast, type Order, type RefillRule } from '@/lib/refill';

// The web build renders once on a server, where there is nothing to read from.
const nowhere = { getItem: async () => null, setItem: async () => {}, removeItem: async () => {} };
const storage = createJSONStorage(() => (typeof window === 'undefined' ? nowhere : AsyncStorage));

type Toast = { text: string; undo?: () => void; key: number };
type Settings = { autoAdd: boolean };
export type Return = { code: string; id: string; qty: number; reason: string; at: number };
export type Message = Notice & { read: boolean };

// Pitch mode only, so the finished and few left states can be shown.
const sampleStock: Record<string, Level> = { evap: 'none', malt: 'few', cornflakes: 'few' };

type State = {
  ready: boolean;
  basket: Basket;
  orders: Order[];
  rules: Record<string, RefillRule>;
  // Which purchase cycle an item was already auto added for, so it is never added twice.
  autoAdded: Record<string, number>;
  settings: Settings;
  budget: number | null;
  storeId: string;
  watches: Record<string, number>;
  name: string;
  greeted: boolean;
  wants: Wants;
  basketAt: number;
  planned: Notice[];
  inbox: Message[];
  returns: Return[];
  ifMissing: 'swap' | 'refund';
  stock: Record<string, Level>;
  // When the alert was asked for.
  bellFor: Record<string, number>;
  // Pitch mode only: price alerts waiting to come true, and prices that already dropped.
  drops: Record<string, { at: number; below: number }>;
  prices: Record<string, number>;
  // Barcodes this phone was taught.
  learned: Record<string, string>;
  // The live server is taking no real money yet.
  practice: boolean;
  toast: Toast | null;

  add: (id: string, qty?: number) => void;
  addMany: (lines: { id: string; qty: number }[], text: string) => void;
  setQty: (id: string, qty: number) => void;
  swap: (s: Swap) => void;
  empty: () => void;
  setRule: (id: string, rule: RefillRule) => void;
  set: (s: Partial<Settings>) => void;
  setBudget: (n: number | null) => void;
  setStore: (id: string) => void;
  watch: (id: string, below: number | null) => void;
  say: (text: string, undo?: () => void) => void;
  hush: (key?: number) => void;
  runAutoAdd: () => void;
  checkout: (mode: Order['mode']) => string;
  greet: (name: string) => void;
  want: (w: Partial<Wants>) => void;
  post: (n: Omit<Notice, 'id' | 'at'>) => void;
  arrive: (planned: Notice[]) => void;
  readAll: () => void;
  giveBack: (r: Omit<Return, 'at'>) => void;
  bell: (id: string) => void;
  learn: (code: string, id: string) => void;
  settlePitch: () => Omit<Notice, 'id' | 'at'>[];
  feed: (prices: { id: string; price: number }[], stock: Record<string, Level>) => void;
};

export const useApp = create<State>()(
  persist(
    (set, get) => ({
      ready: false,
      basket: {},
      orders: sampleOrders(Date.now()),
      rules: {},
      autoAdded: {},
      settings: { autoAdd: false },
      budget: null,
      storeId: 'ketu',
      watches: {},
      name: '',
      greeted: false,
      wants: { orders: true, offers: true, refills: true },
      basketAt: 0,
      planned: [],
      inbox: [],
      returns: [],
      practice: false,
      ifMissing: 'swap',
      stock: live ? {} : sampleStock,
      bellFor: {},
      drops: {},
      prices: {},
      learned: {},
      toast: null,

      add: (id, qty = 1) =>
        // A new change retires any older Undo, so undoing can never throw this one away.
        set((s) => ({ toast: null, basketAt: Date.now(), basket: { ...s.basket, [id]: Math.min(99, (s.basket[id] ?? 0) + qty) } })),

      addMany: (lines, text) => {
        const before = get().basket;
        const next = { ...before };
        for (const l of lines) next[l.id] = Math.min(99, (next[l.id] ?? 0) + l.qty);
        set({ basket: next, basketAt: Date.now() });
        get().say(text, () => set({ basket: before }));
      },

      setQty: (id, qty) =>
        set((s) => {
          const { [id]: _, ...rest } = s.basket;
          return { toast: null, basketAt: Date.now(), basket: qty > 0 ? { ...s.basket, [id]: Math.min(99, qty) } : rest };
        }),

      swap: (w) => {
        const before = get().basket;
        set({ basket: applySwap(before, w) });
        get().say(`Swapped to ${w.to.name.toLowerCase()}, ${w.to.size}`, () => set({ basket: before }));
      },

      empty: () => {
        const before = get().basket;
        if (!count(before)) return;
        set({ basket: {} });
        get().say('Basket emptied', () => set({ basket: before }));
      },

      setRule: (id, rule) => set((s) => ({ rules: { ...s.rules, [id]: { ...s.rules[id], ...rule } } })),
      set: (p) => set((s) => ({ settings: { ...s.settings, ...p } })),
      setBudget: (budget) => set({ budget }),
      setStore: (storeId) => set({ storeId }),
      watch: (id, below) =>
        set((s) => {
          const { [id]: _, ...watches } = s.watches;
          const { [id]: __, ...drops } = s.drops;
          if (below === null) return { watches, drops };
          return { watches: { ...watches, [id]: below }, drops: live ? drops : { ...drops, [id]: { at: Date.now() + PITCH_WAIT, below } } };
        }),

      say: (text, undo) => set({ toast: { text, undo, key: Date.now() } }),
      hush: (key) => set((s) => (key && s.toast?.key !== key ? s : { toast: null })),

      runAutoAdd: () => {
        const s = get();
        if (!s.settings.autoAdd) return;
        const due = forecast(s.orders, s.rules, Date.now()).filter(
          (f) => isLow(f) && !s.basket[f.id] && s.autoAdded[f.id] !== Math.round(f.runsOutAt),
        );
        if (!due.length) return;
        const names = due.map((f) => product(f.id).short);
        set({ autoAdded: { ...s.autoAdded, ...Object.fromEntries(due.map((f) => [f.id, Math.round(f.runsOutAt)])) } });
        s.addMany(
          due.map((f) => ({ id: f.id, qty: f.usualQty })),
          names.length > 2 ? `${names.length} items running low went into your basket` : `Added ${names.join(' and ')}, running low`,
        );
      },

      // Demo checkout. Replace the body with a server call that charges the
      // shopper and returns a signed code. See README, "Going live".
      checkout: (mode) => {
        const s = get();
        const order: Order = {
          code: passCode(),
          at: Date.now(),
          storeId: s.storeId,
          mode,
          ifMissing: s.ifMissing,
          lines: Object.entries(s.basket).map(([id, qty]) => ({ id, qty })),
          total: total(s.basket),
        };
        set({ orders: [...s.orders, order], basket: {}, toast: null });
        return order.code;
      },

      greet: (name) => set({ name: name.trim().slice(0, 40), greeted: true }),
      want: (w) => set((s) => ({ wants: { ...s.wants, ...w } })),
      post: (n) => set((s) => ({ inbox: [{ ...n, id: `now.${Date.now()}`, at: Date.now(), read: false }, ...s.inbox].slice(0, 60) })),
      // Messages whose time has come move into the message list. The rest are replaced by the new plan.
      arrive: (next) =>
        set((s) => {
          const now = Date.now();
          const known = new Set(s.inbox.map((m) => m.id));
          const due = s.planned
            // The time is part of the name, so next week's reminder is not mistaken for this week's.
            .map((n) => ({ ...n, id: `${n.id}@${n.at}`, read: false }))
            .filter((n) => n.at <= now && !known.has(n.id) && !/^(back|drop)\./.test(n.id));
          return { planned: next, inbox: due.length ? [...due.reverse(), ...s.inbox].slice(0, 60) : s.inbox };
        }),
      readAll: () => set((s) => ({ inbox: s.inbox.map((m) => ({ ...m, read: true })) })),
      giveBack: (r) => set((s) => ({ returns: [{ ...r, at: Date.now() }, ...s.returns] })),
      bell: (id) => set((s) => { const { [id]: on, ...rest } = s.bellFor; return { bellFor: on ? rest : { ...s.bellFor, [id]: Date.now() } }; }),
      learn: (code, id) => set((s) => ({ learned: { ...s.learned, [code]: id } })),

      // Pitch mode has no store behind it, so an alert comes true a minute after it is asked for.
      settlePitch: () => {
        const s = get();
        const now = Date.now();
        const news: Omit<Notice, 'id' | 'at'>[] = [];
        const back = Object.keys(s.bellFor).filter((id) => now - s.bellFor[id] >= PITCH_WAIT);
        const cut = Object.keys(s.drops).filter((id) => now >= s.drops[id].at);
        if (live || (!back.length && !cut.length)) return news;
        const stock = { ...s.stock }, bellFor = { ...s.bellFor }, drops = { ...s.drops }, prices = { ...s.prices }, watches = { ...s.watches };
        for (const id of back) { stock[id] = 'plenty'; delete bellFor[id]; news.push(backNotice(id, s.storeId)); }
        for (const id of cut) { prices[id] = drops[id].below; news.push(dropNotice(id, drops[id].below)); delete drops[id]; delete watches[id]; }
        applyPrices(Object.entries(prices).map(([id, price]) => ({ id, price })));
        set({ stock, bellFor, drops, prices, watches });
        for (const n of news) get().post(n);
        return news;
      },

      feed: (prices, stock) => { applyPrices(prices); set({ stock }); },
    }),
    {
      name: 'bokku.v2',
      storage,
      partialize: ({ basket, orders, rules, autoAdded, settings, budget, storeId, watches, name, greeted, wants, basketAt, planned, inbox, returns, ifMissing, bellFor, drops, prices, learned, stock }) => ({
        basket, rules, autoAdded, settings, budget, storeId, watches, name, greeted, wants, basketAt, planned, inbox, returns, ifMissing, bellFor, drops, prices, learned, stock,
        // Pass tokens open a door, so they are never written to ordinary storage.
        orders: orders.map(({ token: _, ...o }) => o),
      }),
      // Drop anything the shop no longer stocks so an old basket cannot break the app.
      merge: (saved, now) => {
        const s = { ...now, ...(saved as Partial<State>) };
        s.basket = Object.fromEntries(Object.entries(s.basket).filter(([id]) => maybeProduct(id)));
        s.orders = s.orders.map((o) => ({ ...o, lines: o.lines.filter((l) => maybeProduct(l.id)) }));
        // Alerts saved by an older version had no time on them.
        s.bellFor = Object.fromEntries(Object.entries(s.bellFor).map(([id, at]) => [id, Number(at) > 1 ? at : Date.now()]));
        applyPrices(Object.entries(s.prices).map(([id, price]) => ({ id, price })));
        return s;
      },
      onRehydrateStorage: () => () => useApp.setState({ ready: true }),
    },
  ),
);

export function useForecast(): Forecast[] {
  const orders = useApp((s) => s.orders);
  const rules = useApp((s) => s.rules);
  return forecast(orders, rules, Date.now());
}

// Short lived interface state, never saved.
type Ui = {
  menu: string | null;
  searching: boolean;
  panel: boolean;
  jump: { aisle: string; key: number } | null;
  typing: number;
  budgeting: number;
  open: (p: Partial<Omit<Ui, 'open'>>) => void;
};
export const useUi = create<Ui>((set) => ({
  menu: null, searching: false, panel: false, jump: null, typing: 0, budgeting: 0,
  open: (p) => set(p),
}));
