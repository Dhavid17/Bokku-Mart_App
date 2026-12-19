import type { BottomTabBarProps } from 'expo-router/js-tabs';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';

import { tick } from '@bokku/shared/feel';
import { Txt } from '@bokku/shared/kit';
import { color } from '@bokku/shared/theme';
import { useStaff } from '@/lib/store';
import { page } from './frame';

const tabs: Record<string, [string, string]> = {
  index: ['Pack', 'M5 9h14l-1 11H6zM9 9V7a3 3 0 0 1 6 0v2'],
  door: ['Door', 'M6 21V4h12v17M3.500 21h17M14.500 12v1.500'],
  today: ['Today', 'M5 20v-7M12 20V4M19 20v-11'],
};

export function Bar({ state, navigateToTab }: BottomTabBarProps) {
  const { bottom } = useSafeAreaInsets();
  const waiting = useStaff((s) => s.jobs.filter((j) => j.status === 'paid').length);
  return (
    <View style={{ backgroundColor: color.ink, paddingBottom: Math.max(bottom, 8), paddingTop: 8 }}>
      <View style={[page, { flexDirection: 'row' }]} accessibilityRole="tablist">
        {state.routes.map((r, i) => {
          const on = state.index === i;
          const [name, icon] = tabs[r.name];
          return (
            <Pressable key={r.key} accessibilityRole="tab" aria-selected={on} accessibilityState={{ selected: on }}
              accessibilityLabel={r.name === 'index' && waiting ? `Pack, ${waiting} waiting` : name}
              onPress={() => { tick(); navigateToTab(r.key); }} style={{ flex: 1, alignItems: 'center', minHeight: 56, justifyContent: 'center', gap: 2 }}>
              <Svg width={28} height={28} viewBox="0 0 24 24"><Path d={icon} stroke={on ? color.yellow : color.paper} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" fill="none" /></Svg>
              <Txt v="small" c={on ? color.yellow : color.paper}>{name}{r.name === 'index' && waiting ? ` ${waiting}` : ''}</Txt>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}
