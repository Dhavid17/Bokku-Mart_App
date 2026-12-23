import * as Location from 'expo-location';
import { router, type Href } from 'expo-router';
import { useEffect, useState } from 'react';
import { BackHandler, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, { interpolate, useAnimatedStyle, useSharedValue, withTiming, Easing } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { product } from '@bokku/shared/catalog';
import { km, stores } from '@bokku/shared/stores';
import { tick } from '@bokku/shared/feel';
import { naira } from '@bokku/shared/money';
import { hasServer, switchMode } from '@bokku/shared/mode';
import { live } from '@bokku/shared/server';
import { useApp, useUi } from '@/state/store';
import { Button, Gap, Glyph, IconButton, Press, Row, Txt } from '@bokku/shared/kit';
import { usePage } from './shelf';
import { color, gutter } from '@bokku/shared/theme';

const ease = { duration: 260, easing: Easing.out(Easing.cubic) };

const within = <T,>(p: Promise<T>, ms: number) =>
  Promise.race([p.catch(() => null), new Promise<null>((f) => setTimeout(() => f(null), ms))]);

// Choosing a store needs no precision. A place from the last hour is enough, and a rough fix beats none indoors.
async function whereAmI(): Promise<Location.LocationObject | null> {
  return (
    (await within(Location.getLastKnownPositionAsync({ maxAge: 3_600_000 }), 3000)) ??
    (await within(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced }), 9000)) ??
    (await within(Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Low }), 9000)) ??
    (await within(Location.getLastKnownPositionAsync(), 2000))
  );
}

/** Slides over from the left: which store, past trips, price alerts. */
export function Panel() {
  const { top, bottom } = useSafeAreaInsets();
  const width = Math.min(usePage() * 0.88, 420);
  const open = useUi((u) => u.open);
  const { storeId, setStore, watches, watch, orders, inbox } = useApp();
  const unread = inbox.filter((m) => !m.read).length;
  const go = (to: Href) => { close(); router.push(to); };
  const since = new Date(); since.setDate(1); since.setHours(0, 0, 0, 0);
  const spent = orders.filter((o) => o.at >= since.getTime() && o.status !== 'awaiting_payment').reduce((t, o) => t + o.total, 0);
  const x = useSharedValue(-width);
  const [here, setHere] = useState<{ lat: number; lng: number } | null>(null);
  const [note, setNote] = useState('');
  const [finding, setFinding] = useState(false);

  const shut = () => open({ panel: false });
  const close = () => { x.value = withTiming(-width, ease, (ok) => { if (ok) scheduleOnRN(shut); }); };

  useEffect(() => {
    x.value = withTiming(0, ease);
    if (Platform.OS === 'web') return;
    const b = BackHandler.addEventListener('hardwareBackPress', () => { close(); return true; });
    return () => b.remove();
  }, []);

  const pan = Gesture.Pan().activeOffsetX(-14).failOffsetY([-14, 14])
    .onUpdate((e) => { x.value = Math.min(0, e.translationX); })
    .onEnd((e) => {
      if (e.translationX < -70 || e.velocityX < -500) x.value = withTiming(-width, ease, (ok) => { if (ok) scheduleOnRN(shut); });
      else x.value = withTiming(0, ease);
    });
  const slide = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const veil = useAnimatedStyle(() => ({ opacity: interpolate(x.value, [-width, 0], [0, 1]) }), [width]);

  const locate = async () => {
    setFinding(true);
    setNote('');
    try {
      if (!(await Location.requestForegroundPermissionsAsync()).granted) {
        setNote('Location is off for this app. Pick your store below, or turn it on in Settings.');
        return;
      }
      if (!(await Location.hasServicesEnabledAsync())) {
        setNote('Location is off on this phone. Turn it on, or pick your store below.');
        return;
      }
      const spot = await whereAmI();
      if (!spot) {
        setNote('We could not find you. Step outside or check your signal, or pick your store below.');
        return;
      }
      const { coords } = spot;
      const me = { lat: coords.latitude, lng: coords.longitude };
      setHere(me);
      setStore([...stores].sort((a, b) => km(me, a) - km(me, b))[0].id);
    } catch {
      setNote('We could not find you. Check your signal, or pick your store below.');
    } finally {
      setFinding(false);
    }
  };

  const list = here ? [...stores].sort((a, b) => km(here, a) - km(here, b)) : stores;
  return (
    <View style={StyleSheet.absoluteFill}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(11, 26, 94, 0.48)' }, veil]}>
        <Pressable accessibilityLabel="Close" style={{ flex: 1 }} onPress={close} />
      </Animated.View>
      <GestureDetector gesture={pan}>
        <Animated.View style={[s.sheet, { width, paddingTop: top + 8 }, slide]}>
          <View style={{ alignItems: 'flex-end', paddingHorizontal: gutter }}>
            <IconButton name="close" label="Close" onPress={close} />
          </View>
          <ScrollView contentContainerStyle={{ paddingHorizontal: gutter, paddingBottom: bottom + 32 }}>
            {([
              ['/messages', unread ? `Messages, ${unread} new` : 'Messages'],
              ['/wallet', 'Wallet'],
              ['/rewards', 'Rewards and Cheaper Pick'],
              ['/cook', 'Cook for people'],
              ...(live ? [['/account', 'Account'] as const] : []),
            ] as const).map(([to, label]) => (
              <Press key={to} dip={0.99} onPress={() => { tick(); go(to as Href); }} style={s.link}><Txt v="title">{label}</Txt></Press>
            ))}
            {hasServer && (
              <Press dip={0.99} onPress={() => { tick(); void switchMode(live ? 'demo' : 'live'); }} style={s.link}>
                <Txt v="title">{live ? 'Try the demo' : 'Leave the demo'}</Txt>
                <Txt v="small" c={color.inkSoft}>{live ? 'Sample data, no account. Your real basket stays as it is.' : 'You are on sample data. Go back to the real app.'}</Txt>
              </Press>
            )}
            <Gap h={22} />
            <Txt v="title">Your store</Txt>
            <Gap h={12} />
            <Button tone="quiet" label={finding ? 'Looking for you' : 'Find the nearest one'} disabled={finding} onPress={locate} />
            {!!note && <Txt v="small" c={color.red} style={{ marginTop: 10 }}>{note}</Txt>}
            <Gap h={10} />
            {list.map((st) => {
              const on = st.id === storeId;
              return (
                // The chosen row sticks out past the text, so every name keeps one left edge.
                <Press key={st.id} dip={0.99} accessibilityState={{ selected: on }} onPress={() => { tick(); setStore(st.id); }} style={[s.store, on && { backgroundColor: color.yellow }]}>
                  <View style={{ flex: 1 }}>
                    <Txt v="strong">{st.name}</Txt>
                    <Txt v="small" c={on ? color.ink : color.inkSoft} numberOfLines={1}>
                      {here ? `${st.address}, about ${Math.max(1, Math.round(km(here, st)))} km` : st.address}
                    </Txt>
                  </View>
                  {on && <Glyph name="check" />}
                </Press>
              );
            })}

            <Gap h={26} />
            <Txt v="title">Past trips</Txt>
            {spent > 0 && <Txt c={color.inkSoft} style={{ marginTop: 2 }}>{naira(spent)} spent in {since.toLocaleDateString('en-GB', { month: 'long' })}</Txt>}
            <Gap h={6} />
            {[...orders].reverse().slice(0, 6).map((o) => (
              <Press key={o.code} dip={0.99} onPress={() => { close(); router.push(`/pass/${o.code}`); }} style={s.line}>
                <Txt v="strong" style={{ flex: 1 }}>{new Date(o.at).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</Txt>
                <Txt v="strong">{naira(o.total)}</Txt>
              </Press>
            ))}

            <Gap h={26} />
            <Txt v="title">Price alerts</Txt>
            <Gap h={6} />
            {!Object.keys(watches).length && <Txt c={color.inkSoft}>Open any product and choose a price. We will tell you when it drops that low.</Txt>}
            {Object.entries(watches).map(([id, below]) => (
              <Row key={id} style={s.line}>
                <View style={{ flex: 1 }}>
                  <Txt v="strong">{product(id).name}, {product(id).size}</Txt>
                  <Txt v="small" c={color.inkSoft}>Waiting for {naira(below)}, now {naira(product(id).price)}</Txt>
                </View>
                <IconButton name="bin" size={40} label={`Stop watching ${product(id).short}`} onPress={() => watch(id, null)} />
              </Row>
            ))}
          </ScrollView>
        </Animated.View>
      </GestureDetector>
    </View>
  );
}

const s = StyleSheet.create({
  sheet: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: color.paper },
  store: { marginHorizontal: -12, paddingHorizontal: 12, paddingVertical: 9, borderRadius: 10, flexDirection: 'row', alignItems: 'center', minHeight: 58 },
  link: { minHeight: 48, justifyContent: 'center' },
  line: { flexDirection: 'row', alignItems: 'center', minHeight: 50, gap: 12 },
});
