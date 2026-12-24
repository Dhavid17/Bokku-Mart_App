import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

import { color } from './theme';

type Glow = { x: number; y: number; r: number; c: string; o: number };

function Light({ g, id, drift }: { g: Glow; id: string; drift: number }) {
  const t = useSharedValue(0);
  const still = useReducedMotion();
  useEffect(() => {
    if (!still) t.value = withRepeat(withTiming(1, { duration: 3200 + drift * 900, easing: Easing.inOut(Easing.sin) }), 2, true);
  }, [still]);
  // Each light breathes out and back once when a page opens, then rests. A screen that never
  // stops moving tires the eye and keeps screen readers waiting.
  const move = useAnimatedStyle(() => ({
    transform: [{ translateX: (t.value - 0.5) * 24 * (drift % 2 ? 1 : -1) }, { translateY: (t.value - 0.5) * 16 }, { scale: 1 + t.value * 0.08 }],
  }));
  return (
    <Animated.View style={[StyleSheet.absoluteFill, move]}>
      <Svg width="100%" height="100%">
        <Defs>
          <RadialGradient id={id} cx={`${g.x}%`} cy={`${g.y}%`} rx={`${g.r}%`} ry={`${g.r * 0.9}%`} fx={`${g.x}%`} fy={`${g.y}%`}>
            <Stop offset="0" stopColor={g.c} stopOpacity={g.o} />
            <Stop offset="1" stopColor={g.c} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect x="0" y="0" width="100%" height="100%" fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
  );
}

const sets = {
  day: [
    { x: 88, y: 8, r: 70, c: color.blue, o: 0.2 },
    { x: 6, y: 30, r: 55, c: color.yellow, o: 0.26 },
  ],
  night: [
    { x: 85, y: 5, r: 75, c: '#4F6BFF', o: 0.55 },
    { x: 0, y: 70, r: 60, c: color.yellow, o: 0.14 },
  ],
} satisfies Record<string, Glow[]>;

/** Soft Bokku blue and yellow light behind a header. Sits under everything and takes no taps. */
export function Aura({ tone = 'day', name }: { tone?: keyof typeof sets; name: string }) {
  return (
    <View style={[StyleSheet.absoluteFill, { overflow: 'hidden', pointerEvents: 'none' }]}>
      {sets[tone].map((g, i) => <Light key={i} g={g} id={`${name}${i}`} drift={i} />)}
    </View>
  );
}
