import { useFonts } from 'expo-font';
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
import { live, server } from '@bokku/shared/server';
import { color, gutter, lift } from '@bokku/shared/theme';
import { alertNow, allowAlerts } from '@/lib/alerts';
import { useStaff } from '@/lib/store';
import { page } from '@/ui/frame';

void SplashScreen.preventAutoHideAsync();

function Toast() {
  const { top, bottom } = useSafeAreaInsets();
  // At the door the bottom of the screen is the button, so messages go to the top.
  const door = usePathname() === '/door';
  const toast = useStaff((s) => s.toast);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => useStaff.setState((s) => (s.toast?.key === toast.key ? { toast: null } : s)), 4000);
    return () => clearTimeout(t);
  }, [toast?.key]);
  if (!toast) return null;
  return (
    <View style={{ position: 'absolute', left: gutter, right: gutter, ...(door ? { top: top + 60 } : { bottom: bottom + 92 }), alignItems: 'center', pointerEvents: 'none' }}>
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
  const [job, setJob] = useState<'loading' | 'yes' | 'no'>(live ? 'loading' : 'yes');
  useEffect(() => {
    if (!server || !session) return;
    void server.from('staff').select('store_id, role, active').maybeSingle().then(({ data }) => {
      if (data?.active) useStaff.setState({ storeId: data.store_id });
      setJob(data?.active ? 'yes' : 'no');
    });
  }, [session?.user.id]);

  if (!live || (session && job === 'yes')) return children;
  if (!ready || (session && job === 'loading')) return null;
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: color.wall }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: top + 40, paddingBottom: bottom + 24, paddingHorizontal: gutter }}>
        <View style={page}>
          {session ? (
            <View style={{ gap: 16 }}>
              <Txt v="display">You are not on a store team yet</Txt>
              <Txt>Ask your manager to add {session.user.email}. Then sign in again.</Txt>
              <Button label="Sign out" onPress={() => void server?.auth.signOut()} />
            </View>
          ) : <SignIn note="For store staff. Use the email your manager has for you." />}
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
        <Stack screenOptions={{ headerShown: false, fullScreenGestureEnabled: true, contentStyle: { backgroundColor: color.paper } }} />
        <Toast />
      </Gate>
    </GestureHandlerRootView>
  );
}
