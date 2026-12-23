import { useFonts } from 'expo-font';
import * as Notifications from 'expo-notifications';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { AppState, Platform } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';

import { fonts as fontFiles } from '@bokku/shared/fonts';
import { account, live } from '@bokku/shared/server';
import { book, checkWatches, register, safeUrl, tell } from '@/lib/notices';
import { go } from '@/lib/go';
import { plan } from '@/lib/plan';
import { loadRewards } from '@/lib/rewards';
import { loadNews, loadOrders, loadShelves, saveBasketSoon } from '@/lib/sync';
import { forecast } from '@/lib/refill';
import { useApp } from '@/state/store';
import { color } from '@bokku/shared/theme';
import { Toast } from '@/ui/toast';

void SplashScreen.preventAutoHideAsync();

// The automations, all in one place. They run when the app opens, comes back, or leaves the screen.
function useAutomations(ready: boolean) {
  const { orders, rules, settings, watches, basket, basketAt, wants, greeted, storeId, bellFor, drops } = useApp();

  useEffect(() => {
    if (!ready) return;
    const run = () => {
      const s = useApp.getState();
      s.settlePitch();
      s.arrive(s.planned);
      s.runAutoAdd();
      if (live) void checkWatches(s.watches, (id, n) => { s.watch(id, null); s.post(n); });
      void loadShelves();
      void loadOrders();
      void loadRewards();
    };
    run();
    const sub = AppState.addEventListener('change', (v) => { if (v === 'active') run(); });
    return () => sub.remove();
  }, [ready, settings.autoAdd, storeId]);

  // Any change makes a fresh plan, so a paid basket never gets a "you left something" message.
  useEffect(() => {
    if (!ready || !greeted) return;
    const t = setTimeout(() => {
      const now = Date.now();
      const next = plan({ basket, basketAt, orders, wants, live, storeId, bellFor, drops, forecast: forecast(orders, rules, now) }, now);
      useApp.getState().arrive(next);
      void book(next);
    }, 400);
    return () => clearTimeout(t);
  }, [ready, greeted, orders, rules, basket, basketAt, wants, watches, bellFor, drops, storeId]);

  // The phone's own alarm shows the message. This makes the shelf and the price agree with it.
  useEffect(() => {
    if (!ready || live) return;
    const t = setInterval(() => {
      if (AppState.currentState !== 'active' && Platform.OS !== 'web') return;
      for (const n of useApp.getState().settlePitch()) { useApp.getState().say(n.title); void tell(n); }
    }, 3000);
    return () => clearInterval(t);
  }, [ready]);

  useEffect(() => { if (ready) saveBasketSoon(); }, [ready, basket, storeId]);

  useEffect(() => {
    if (!ready || !live) return;
    let who = '';
    const look = () => {
      const now = account.now()?.user.id ?? '';
      if (now && now !== who) { void loadOrders(); void loadNews(); void loadRewards(); void register(); }
      who = now;
    };
    look();
    const stop = account.watch(look);
    const t = setInterval(() => { if (AppState.currentState === 'active') void loadNews(); }, 20_000);
    return () => { stop(); clearInterval(t); };
  }, [ready]);

  useEffect(() => {
    if (!ready || Platform.OS === 'web') return;
    const follow = (r: Notifications.NotificationResponse | null) => {
      const url = safeUrl(r?.notification.request.content.data?.url);
      if (url) go(url);
    };
    follow(Notifications.getLastNotificationResponse());
    const sub = Notifications.addNotificationResponseReceivedListener(follow);
    return () => sub.remove();
  }, [ready]);
}

export default function Root() {
  const [fonts, failed] = useFonts(fontFiles);
  const ready = useApp((s) => s.ready) && (fonts || !!failed);
  useEffect(() => { if (ready) void SplashScreen.hideAsync(); }, [ready]);
  useAutomations(ready);
  if (!ready) return null;

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: color.paper }}>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: color.paper },
          // Swipe back from anywhere on iPhone. Android keeps its own back gesture on both edges.
          fullScreenGestureEnabled: true,
          animation: Platform.OS === 'android' ? 'ios_from_right' : 'default',
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="welcome" options={{ animation: 'fade', gestureEnabled: false }} />
        <Stack.Screen name="product/[id]" />
        <Stack.Screen name="pass/[code]" options={{ animation: 'slide_from_bottom' }} />
        <Stack.Screen name="game" options={{ animation: 'slide_from_bottom', gestureEnabled: false }} />
      </Stack>
      <Toast />
    </GestureHandlerRootView>
  );
}
