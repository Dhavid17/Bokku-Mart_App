import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';

import { naira } from './money';
import { Txt } from './kit';
import { color } from './theme';

/** Budget in words first, bar second. */
export function Meter({ spent, budget, dark }: { spent: number; budget: number; dark?: boolean }) {
  const left = budget - spent;
  const part = Math.min(1, spent / budget);
  const bar = useAnimatedStyle(() => ({ width: withTiming(`${part * 100}%`, { duration: 260 }) }), [part]);
  return (
    <View>
      <View style={[m.track, { backgroundColor: dark ? color.night : color.line }]}>
        <Animated.View style={[m.fill, { backgroundColor: left < 0 ? color.red : dark ? color.yellow : color.blue }, bar]} />
      </View>
      <Txt v="small" c={dark ? color.paper : color.ink} style={{ marginTop: 6 }}>
        {left < 0 ? `${naira(-left)} over your ${naira(budget)} budget` : `${naira(left)} left of ${naira(budget)}`}
      </Txt>
    </View>
  );
}
const m = StyleSheet.create({ track: { height: 8, borderRadius: 4, overflow: 'hidden' }, fill: { height: 8, borderRadius: 4 } });
