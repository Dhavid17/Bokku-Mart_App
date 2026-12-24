import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import Animated, { useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { tick } from '@bokku/shared/feel';
import { Txt } from '@bokku/shared/kit';
import { color, gutter, lift } from '@bokku/shared/theme';
import { useStaff } from '@/lib/store';
import { page } from './frame';

const tabs: Record<string, [string, string]> = {
  index: ['Pack', 'M5 9h14l-1 11H6zM9 9V7a3 3 0 0 1 6 0v2'],
  door: ['Door', 'M6 21V4h12v17M3.500 21h17M14.500 12v1.500'],
  today: ['Today', 'M5 20v-7M12 20V4M19 20v-11'],
};
const PAD = 5;

export function Bar({ state, navigateToTab }: BottomTabBarProps) {
  const { bottom } = useSafeAreaInsets();
  const waiting = useStaff((s) => s.jobs.filter((j) => j.status === 'paid').length);
  const [cell, setCell] = useState(0);
  // The light pill slides to the chosen tab.
  const blob = useAnimatedStyle(() => ({ width: cell, transform: [{ translateX: withSpring(state.index * cell, { damping: 19, stiffness: 240 }) }] }), [cell, state.index]);
  return (
    <View style={{ backgroundColor: color.wall, paddingBottom: Math.max(bottom, 10), paddingTop: 6, paddingHorizontal: gutter }}>
      <View style={[page, { flexDirection: 'row', backgroundColor: color.paper, borderRadius: 32, padding: PAD, borderWidth: 1, borderColor: color.line }, lift]} accessibilityRole="tablist"
        onLayout={(e) => setCell((e.nativeEvent.layout.width - PAD * 2 - 2) / state.routes.length)}>
        <Animated.View style={[{ position: 'absolute', left: PAD, top: PAD, bottom: PAD, borderRadius: 27, backgroundColor: color.blueSoft }, blob]} />
        {state.routes.map((r, i) => {
          const on = state.index === i;
          const [name, icon] = tabs[r.name];
          const c = on ? color.blue : color.inkSoft;
          return (
            <Pressable key={r.key} accessibilityRole="tab" aria-selected={on} accessibilityState={{ selected: on }}
              accessibilityLabel={r.name === 'index' && waiting ? `Pack, ${waiting} waiting` : name}
              onPress={() => { tick(); navigateToTab(r.key); }} style={{ flex: 1, alignItems: 'center', minHeight: 54, justifyContent: 'center', gap: 2 }}>
              <View>
                <Svg width={24} height={24} viewBox="0 0 24 24"><Path d={icon} stroke={c} strokeWidth={2.2} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Svg>
                {r.name === 'index' && waiting > 0 && (
                  <View style={{ position: 'absolute', left: 14, top: -6, minWidth: 19, height: 19, borderRadius: 10, paddingHorizontal: 5, backgroundColor: color.yellow, alignItems: 'center', justifyContent: 'center' }}>
                    <Txt v="ticket" maxFontSizeMultiplier={1}>{waiting}</Txt>
                  </View>
                )}
              </View>
              <Txt v="ticket" c={c}>{name}</Txt>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
