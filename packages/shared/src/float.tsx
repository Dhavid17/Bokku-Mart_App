import { useEffect, type ReactNode } from 'react';
import Animated, { Easing, FadeInDown, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withRepeat, withTiming } from 'react-native-reanimated';

/** Drifts up and down on a slow loop, each one a little out of step with the next. */
export function Float({ i = 0, children, lift = 8 }: { i?: number; children: ReactNode; lift?: number }) {
  const t = useSharedValue(0);
  const still = useReducedMotion();
  useEffect(() => {
    if (!still) t.value = withDelay(i * 380, withRepeat(withTiming(1, { duration: 2600, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [still]);
  const move = useAnimatedStyle(() => ({ transform: [{ translateY: -t.value * lift }, { rotate: `${(t.value - 0.5) * (i % 2 ? 3 : -3)}deg` }] }));
  return (
    <Animated.View entering={FadeInDown.delay(120 + i * 110).duration(600).springify().damping(16)}>
      <Animated.View style={move}>{children}</Animated.View>
    </Animated.View>
  );
}
