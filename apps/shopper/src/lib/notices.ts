import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { product } from '@bokku/shared/catalog';
import { naira } from '@bokku/shared/money';
import { ask, live } from '@bokku/shared/server';
import type { Kind, Notice } from './plan';

const on = Platform.OS !== 'web';
const channel = (k: Kind) => (k === 'orders' ? 'orders' : 'refill');

if (on) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
  });
}

/** Asks once, in context. Android needs its channels before it will show the question. */
export async function allow(): Promise<boolean> {
  if (!on) return false;
  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('orders', { name: 'Orders and passes', importance: Notifications.AndroidImportance.HIGH });
    await Notifications.setNotificationChannelAsync('refill', { name: 'Refills, prices and baskets', importance: Notifications.AndroidImportance.DEFAULT });
  }
  const now = await Notifications.getPermissionsAsync();
  const ok = now.granted || (await Notifications.requestPermissionsAsync()).granted;
  if (ok && live) void register();
  return ok;
}

/** True once the app has an Expo project, which phones need before a server can reach them. */
export const canPush = () => !!Constants.expoConfig?.extra?.eas?.projectId;

// Links this phone to the signed in shopper, so the server can reach it.
export async function register(): Promise<void> {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  if (!on || !live || !projectId || !(await Notifications.getPermissionsAsync()).granted) return;
  try {
    const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
    await ask('save_push_token', { p_token: data, p_app: 'shopper' });
  } catch { /* Tried again the next time the app opens. */ }
}

export async function tell(n: Pick<Notice, 'title' | 'body' | 'url' | 'kind'>): Promise<void> {
  if (!on || !(await Notifications.getPermissionsAsync()).granted) return;
  await Notifications.scheduleNotificationAsync({
    content: { title: n.title, body: n.body, data: { url: n.url } },
    trigger: Platform.OS === 'android' ? { channelId: channel(n.kind) } : null,
  });
}

let queue: Promise<void> = Promise.resolve();

/** Swaps every booked message for the new plan. Runs one at a time so nothing is booked twice. */
export function book(list: Notice[]): Promise<void> {
  if (!on) return Promise.resolve();
  queue = queue.then(async () => {
    if (!(await Notifications.getPermissionsAsync()).granted) return;
    for (const r of await Notifications.getAllScheduledNotificationsAsync()) {
      const at = Number(r.content.data?.at);
      // Android can be a few minutes late. An order message that is due but not shown yet must survive.
      if (r.content.data?.kind === 'orders' && at && at <= Date.now()) continue;
      await Notifications.cancelScheduledNotificationAsync(r.identifier);
    }
    for (const n of list) {
      if (n.at <= Date.now() + 1000) continue;
      await Notifications.scheduleNotificationAsync({
        identifier: n.id,
        content: { title: n.title, body: n.body, data: { url: n.url, at: n.at, kind: n.kind } },
        trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: n.at, channelId: channel(n.kind) },
      });
    }
  }).catch(() => {});
  return queue;
}

/** Tells the shopper once when a price they asked for arrives, then clears the alert. */
export async function checkWatches(watches: Record<string, number>, found: (id: string, n: Omit<Notice, 'id' | 'at'>) => void): Promise<void> {
  for (const [id, below] of Object.entries(watches)) {
    const p = product(id);
    if (p.price > below) continue;
    const n = { kind: 'offers' as const, title: `${p.name} is now ${naira(p.price)}`, body: `You asked for ${naira(below)} or less.`, url: `/product/${id}` };
    found(id, n);
    await tell(n);
  }
}

// Only screens of this app can be opened from a message, never an outside link.
export const safeUrl = (u: unknown): string | null =>
  typeof u === 'string' && /^\/(basket|refill|messages|wallet|rewards|game|product\/[a-z0-9]{2,30}|pass\/[A-Za-z0-9-]{6,36})?$/.test(u) ? u : null;
