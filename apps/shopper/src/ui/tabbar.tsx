import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Animated, {
  FadeIn, FadeOut, interpolate, useAnimatedStyle, useReducedMotion, useSharedValue, withSequence, withSpring, withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { aisles, product } from '@bokku/shared/catalog';
import { count } from '@bokku/shared/budget';
import { thud, tick } from '@bokku/shared/feel';
import { isLow } from '@/lib/refill';
import { useApp, useForecast, useUi } from '@/state/store';
import { Glyph, Press, Txt } from '@bokku/shared/kit';
import { barShrink } from './screen';
import { maxWidth } from './shelf';
import { barHeight, color, glow, gutter, lift } from '@bokku/shared/theme';

const PAD = 5;
const ROW = 46;
const snap = { damping: 19, stiffness: 240, mass: 0.8 };

type TabName = 'index' | 'refill' | 'scan' | 'basket';
const names: Record<TabName, string> = { index: 'Shop', refill: 'Refill', scan: 'Scan', basket: 'Basket' };

const stroke = { strokeWidth: 2.4, strokeLinecap: 'round', strokeLinejoin: 'round', fill: 'none' } as const;
const still: Record<TabName, string> = {
  index: 'M3 13h18M5 13V5h5v8',
  refill: '',
  scan: 'M4 8V5.500C4 4.700 4.700 4 5.500 4H8M16 4h2.500c.8 0 1.500.7 1.500 1.500V8M20 16v2.500c0 .8-.7 1.500-1.500 1.500H16M8 20H5.500C4.700 20 4 19.300 4 18.500V16',
  basket: 'M4 10h16l-1.800 9.500H5.800z',
};
const moving: Record<TabName, string> = {
  index: 'M13 13v6h6v-6',
  refill: 'M19.500 10A8 8 0 0 0 5 7.500M4.500 4v4h4M4.500 14A8 8 0 0 0 19 16.500M19.500 20v-4h-4',
  scan: 'M7 12h10',
  basket: 'M8 10l3-6M16 10l-3-6',
};

// Each icon makes one small move that says what the tab does, only when it is chosen.
function TabIcon({ name, on, c, bump }: { name: TabName; on: boolean; c: string; bump: number }) {
  const t = useSharedValue(0);
  const calm = useReducedMotion();
  useEffect(() => {
    if (calm || !on) return;
    t.value = 0;
    t.value = withSequence(withTiming(1, { duration: 210 }), withSpring(0, { damping: 9, stiffness: 190 }));
  }, [on, bump]);
  const move = useAnimatedStyle(() => {
    switch (name) {
      case 'index': return { transform: [{ rotate: `${t.value * 16}deg` }] };
      case 'refill': return { transform: [{ rotate: `${t.value * 120}deg` }] };
      case 'scan': return { transform: [{ translateY: interpolate(t.value, [0, 1], [0, 5]) }] };
      default: return { transform: [{ translateY: t.value * -4 }] };
    }
  });
  return (
    <View style={{ width: 24, height: 24 }}>
      {!!still[name] && <Svg width={24} height={24} viewBox="0 0 24 24" style={StyleSheet.absoluteFill}><Path d={still[name]} stroke={c} {...stroke} /></Svg>}
      <Animated.View style={[StyleSheet.absoluteFill, move]}>
        <Svg width={24} height={24} viewBox="0 0 24 24"><Path d={moving[name]} stroke={c} {...stroke} /></Svg>
      </Animated.View>
    </View>
  );
}

export function TabBar({ state, emitter, navigateToTab }: BottomTabBarProps) {
  const { bottom } = useSafeAreaInsets();
  const { menu, searching, panel, open } = useUi();
  const basket = useApp((s) => s.basket);
  const n = count(basket);
  const low = useForecast().filter(isLow);
  const [cell, setCell] = useState(0);
  const at = useSharedValue(state.index);

  useEffect(() => { at.value = withSpring(state.index, snap); }, [state.index]);

  const go = (name: string) => {
    open({ menu: null });
    const route = state.routes.find((r) => r.name === name)!;
    const e = emitter.emit({ type: 'tabPress', target: route.key, canPreventDefault: true });
    if (!e.defaultPrevented) navigateToTab(route.key);
  };

  const app = useApp.getState;
  const menus: Record<TabName, { label: string; run: () => void }[]> = {
    index: aisles.map((a) => ({ label: a.name, run: () => { go('index'); open({ jump: { aisle: a.id, key: Date.now() } }); } })),
    refill: [
      ...(low.length ? [{
        label: `Add everything running low`,
        run: () => { app().addMany(low.map((f) => ({ id: f.id, qty: f.usualQty })), `${low.length} items in your basket`); go('basket'); },
      }] : []),
      { label: 'See what is next to finish', run: () => go('refill') },
    ],
    scan: [
      { label: 'Scan a product', run: () => go('scan') },
      { label: 'Type a barcode', run: () => { go('scan'); open({ typing: Date.now() }); } },
    ],
    basket: [
      { label: 'Set a budget', run: () => { go('basket'); open({ budgeting: Date.now() }); } },
      ...(n ? [{ label: 'Empty the basket', run: () => { open({ menu: null }); app().empty(); } }] : []),
    ],
  };
  const items = menu ? menus[menu as TabName] : [];

  const rise = useSharedValue(0);
  useEffect(() => { rise.value = withSpring(items.length ? items.length * ROW + 12 : 0, snap); }, [items.length]);

  const wrap = useAnimatedStyle(() => ({ paddingHorizontal: interpolate(barShrink.value, [0, 1], [gutter, gutter + 26]) }));
  const pill = useAnimatedStyle(() => ({ height: interpolate(barShrink.value, [0, 1], [barHeight, 50]) + Math.max(0, rise.value) }));
  const tabs = useAnimatedStyle(() => ({ height: interpolate(barShrink.value, [0, 1], [barHeight, 50]) }));
  const word = useAnimatedStyle(() => ({ opacity: 1 - barShrink.value * 1.6, height: interpolate(barShrink.value, [0, 1], [17, 0]) }));
  const round = useAnimatedStyle(() => ({ width: interpolate(barShrink.value, [0, 1], [barHeight, 50]), height: interpolate(barShrink.value, [0, 1], [barHeight, 50]) }));
  const blob = useAnimatedStyle(() => ({ width: cell, transform: [{ translateX: at.value * cell }] }), [cell]);

  if (searching || panel) return null;
  return (
    <>
      {!!menu && (
        <Animated.View entering={FadeIn.duration(140)} exiting={FadeOut.duration(120)} style={[StyleSheet.absoluteFill, s.veil]}>
          <Pressable accessibilityLabel="Close menu" style={{ flex: 1 }} onPress={() => open({ menu: null })} />
        </Animated.View>
      )}
      <Animated.View style={[s.wrap, { bottom: Math.max(bottom, 12) }, wrap]}>
        <View style={s.row}>
          <Animated.View style={[s.pill, lift, pill]}>
            <View style={s.menu}>
              {items.map((m) => (
                <Press key={m.label} dip={0.99} accessibilityRole="menuitem" onPress={() => { tick(); m.run(); }} style={s.item}>
                  <Txt v="strong" numberOfLines={1}>{m.label}</Txt>
                </Press>
              ))}
            </View>
            <Animated.View style={[s.tabs, tabs]} accessibilityRole="tablist" onLayout={(e) => setCell((e.nativeEvent.layout.width - PAD * 2) / state.routes.length)}>
              <Animated.View style={[s.blob, blob]} />
              {state.routes.map((r, i) => {
                const name = r.name as TabName;
                const on = state.index === i;
                const c = on ? color.blue : color.inkSoft;
                return (
                  <Pressable
                    key={r.key}
                    accessibilityRole="tab"
                    accessibilityState={{ selected: on }}
                    aria-selected={on}
                    accessibilityLabel={name === 'basket' && n ? `Basket, ${n} items` : names[name]}
                    accessibilityHint="Hold for shortcuts"
                    accessibilityActions={[{ name: 'longpress', label: 'Shortcuts' }]}
                    onAccessibilityAction={() => open({ menu: name })}
                    delayLongPress={260}
                    onPress={() => { tick(); go(r.name); }}
                    onLongPress={() => { thud(); open({ menu: menu === name ? null : name }); }}
                    style={s.tab}
                  >
                    <View>
                      <TabIcon name={name} on={on} c={c} bump={name === 'basket' ? n : 0} />
                      {name === 'basket' && n > 0 && (
                        <View style={[s.badge, { backgroundColor: on ? color.blue : color.yellow }]}>
                          <Txt v="ticket" maxFontSizeMultiplier={1} c={on ? color.paper : color.ink} style={{ fontVariant: ['tabular-nums'] }}>{n}</Txt>
                        </View>
                      )}
                    </View>
                    <Animated.View style={word}>
                      <Txt v="ticket" maxFontSizeMultiplier={1.1} c={c} numberOfLines={1}>{names[name]}</Txt>
                    </Animated.View>
                  </Pressable>
                );
              })}
            </Animated.View>
          </Animated.View>
          <Animated.View style={round}>
            <Press accessibilityLabel="Search, or paste your list" dip={0.92} onPress={() => { tick(); open({ searching: true, menu: null }); }} style={[s.search, glow]}>
              <Glyph name="search" c={color.paper} size={25} />
            </Press>
          </Animated.View>
        </View>
      </Animated.View>
    </>
  );
}

const s = StyleSheet.create({
  veil: { backgroundColor: 'rgba(14, 20, 51, 0.32)' },
  wrap: { position: 'absolute', left: 0, right: 0, alignItems: 'center', pointerEvents: 'box-none' },
  row: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, width: '100%', maxWidth: maxWidth - gutter * 2 },
  pill: { flex: 1, backgroundColor: color.paper, borderRadius: 32, borderWidth: 1, borderColor: 'rgba(228, 231, 241, 0.9)', justifyContent: 'flex-end', overflow: 'hidden' },
  menu: { position: 'absolute', left: 8, right: 8, top: 10 },
  item: { height: ROW, justifyContent: 'center', paddingHorizontal: 16 },
  tabs: { flexDirection: 'row', padding: PAD },
  tab: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  blob: { position: 'absolute', left: PAD, top: PAD, bottom: PAD, borderRadius: 27, backgroundColor: color.blueSoft },
  badge: { position: 'absolute', left: 15, top: -6, minWidth: 19, height: 19, borderRadius: 10, paddingHorizontal: 5, alignItems: 'center', justifyContent: 'center' },
  search: { flex: 1, borderRadius: 32, backgroundColor: color.blue, alignItems: 'center', justifyContent: 'center' },
});
