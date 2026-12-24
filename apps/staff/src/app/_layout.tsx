import { useFonts } from 'expo-font';
import { Aura } from '@bokku/shared/aura';
import { Stack, usePathname } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { AppState, KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SignIn, useSession } from '@bokku/shared/auth';
import { fonts } from '@bokku/shared/fonts';
import { Button, Txt } from '@bokku/shared/kit';
import { account, ask, live } from '@bokku/shared/server';
import { color, gutter, lift } from '@bokku/shared/theme';
import { alertNow, allowAlerts } from '@/lib/alerts';
import { useStaff } from '@/lib/store';
import { page } from '@/ui/frame';

void SplashScreen.preventAutoHideAsync();

function Toast() {
  const { bottom } = useSafeAreaInsets();
  // At the door, messages sit above the buttons and never cover the answer.
  const door = usePathname() === '/door';
  const toast = useStaff((s) => s.toast);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => useStaff.setState((s) => (s.toast?.key === toast.key ? { toast: null } : s)), 4000);
    return () => clearTimeout(t);
  }, [toast?.key]);
  if (!toast) return null;
  return (
    <View style={{ position: 'absolute', left: gutter, right: gutter, bottom: bottom + (door ? 240 : 92), alignItems: 'center', pointerEvents: 'none' }}>
      <Animated.View key={toast.key} entering={FadeInDown.duration(200)} exiting={FadeOutDown.duration(150)} accessibilityLiveRegion="polite" style={[{ backgroundColor: color.ink, borderRadius: 14, paddingHorizontal: 18, paddingVertical: 15, width: '100%', maxWidth: 540 }, lift]}>
        <Txt v="strong" c={color.paper}>{toast.text}</Txt>
      </Animated.View>
    </View>
  );
}

// The app asks who you are, but the database decides. A shopper who signs in here sees an empty app.
function Gate({ children }: { children: React.ReactNode }) {
  const { top, bottom } = useSafeAreaInsets();
  const { session, ready } = useSession();
  const [job, setJob] = useState<'loading' | 'yes' | 'no' | 'lost'>(live ? 'loading' : 'yes');
  const [tries, again] = useState(0);
  useEffect(() => {
    if (!live || !session) return;
    setJob('loading');
    ask<{ storeId: string } | null>('my_job').then((me) => {
      if (me) useStaff.setState({ storeId: me.storeId });
      setJob(me ? 'yes' : 'no');
    }, () => setJob('lost'));
  }, [session?.user.id, tries]);

  if (!live || (session && job === 'yes')) return children;
  if (!ready || (session && job === 'loading')) return null;
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: color.wall }}>
      <Aura name="gate" />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: top + 40, paddingBottom: bottom + 24, paddingHorizontal: gutter }}>
        <View style={page}>
          {session && job === 'lost' ? (
            <View style={{ gap: 16 }}>
              <Txt v="display">No connection</Txt>
              <Txt>This phone could not reach the store. Check your network.</Txt>
              <Button label="Try again" onPress={() => again((n) => n + 1)} />
            </View>
          ) : session ? (
            <View style={{ gap: 16 }}>
              <Txt v="display">You are not on a store team yet</Txt>
              <Txt>Ask your manager to add {session.user.email}. Then check again.</Txt>
              <Button label="Check again" onPress={() => again((n) => n + 1)} />
              <Button tone="quiet" label="Sign out" onPress={() => void account.signOut()} />
            </View>
          ) : (
            <View style={{ gap: 18 }}>
              <View style={{ alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: color.ink, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 6 }}>
                <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color.yellow }} />
                <Txt v="ticket" c={color.paper}>Bokku Staff</Txt>
              </View>
              <SignIn note="For store staff. Use the email your manager has for you." />
            </View>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

function Watch() {
  const load = useStaff((s) => s.load);
  useEffect(() => {
    void allowAlerts();
    void load();
    const t = live ? setInterval(load, 15_000) : undefined;
    const sub = AppState.addEventListener('change', (v) => { if (v === 'active') void load(); });
    // Pitch mode: one new order lands while you are showing the app.
    const n = live ? undefined : setTimeout(() => {
      const j = useStaff.getState().newPitchJob();
      if (j) { useStaff.getState().say(`New order from ${j.who}`); void alertNow('New order to pack', `${j.who}, 5 items`); }
    }, 45_000);
    return () => { clearInterval(t); clearTimeout(n); sub.remove(); };
  }, []);
  return null;
}

export default function Root() {
  const [ok, failed] = useFonts(fonts);
  const ready = ok || !!failed;
  useEffect(() => { if (ready) void SplashScreen.hideAsync(); }, [ready]);
  if (!ready) return null;
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <StatusBar style="light" />
      <Gate>
        <Watch />
        <Stack screenOptions={{ headerShown: false, fullScreenGestureEnabled: true, contentStyle: { backgroundColor: color.wall } }} />
        <Toast />
      </Gate>
    </GestureHandlerRootView>
  );
}
