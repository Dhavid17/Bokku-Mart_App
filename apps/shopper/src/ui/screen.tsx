import { useIsFocused } from 'expo-router';
import { useEffect, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, {
  interpolate, makeMutable, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, withTiming,
  type AnimatedRef,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { scheduleOnRN } from 'react-native-worklets';

import { Aura } from '@bokku/shared/aura';
import { Txt } from '@bokku/shared/kit';
import { maxWidth } from './shelf';
import { barHeight, color, gutter } from '@bokku/shared/theme';

// 0 = full tab bar, 1 = shrunk. Shared by every tab.
export const barShrink = makeMutable(0);

export function useFoot(): number {
  const { bottom } = useSafeAreaInsets();
  return Math.max(bottom, 12) + barHeight + 14;
}

type Props = {
  title: string;
  field?: string;
  top: ReactNode;
  children?: ReactNode;
  foot?: number;
  scrollRef?: AnimatedRef<Animated.ScrollView>;
  onY?: (y: number) => void;
  onBody?: (y: number) => void;
};

/** A page whose big title folds into a slim bar, while the tab bar shrinks on the way down. */
export function Screen({ title, field = color.wall, top, children, foot = 0, scrollRef, onY, onBody }: Props) {
  const insets = useSafeAreaInsets();
  const under = useFoot();
  const y = useSharedValue(0);
  const focused = useIsFocused();

  useEffect(() => { if (focused) barShrink.value = withTiming(0, { duration: 180 }); }, [focused]);

  const onScroll = useAnimatedScrollHandler({
    onScroll: (e, ctx: { last?: number; mark?: number }) => {
      const now = e.contentOffset.y;
      const step = now - (ctx.last ?? now);
      const end = e.contentSize.height - e.layoutMeasurement.height;
      y.value = now;
      if (now < 24) barShrink.value = withTiming(0, { duration: 200 });
      else if (step > 3 && now < end) barShrink.value = withTiming(1, { duration: 220 });
      else if (step < -6) barShrink.value = withTiming(0, { duration: 200 });
      ctx.last = now;
      if (onY && Math.abs(now - (ctx.mark ?? -99)) > 24) {
        ctx.mark = now;
        scheduleOnRN(onY, now);
      }
    },
  });

  const slim = useAnimatedStyle(() => ({
    opacity: interpolate(y.value, [44, 84], [0, 1], 'clamp'),
    transform: [{ translateY: interpolate(y.value, [44, 84], [-8, 0], 'clamp') }],
  }));
  // Keeps the header colour behind the pull down bounce on iOS.
  const bounce = useAnimatedStyle(() => ({ height: Math.max(0, -y.value) }));

  return (
    <View style={{ flex: 1, backgroundColor: color.wall }}>
      <Animated.View style={[StyleSheet.absoluteFill, { bottom: undefined, backgroundColor: field }, bounce]} />
      <Animated.ScrollView
        ref={scrollRef}
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingBottom: under + foot + 20 }}
      >
        <View style={{ backgroundColor: field, paddingTop: insets.top + 8, paddingBottom: 24 }}>
          {field !== color.ink && <Aura name="screen" />}
          <View style={st.page}>{top}</View>
        </View>
        <View style={st.page} onLayout={(e) => onBody?.(e.nativeEvent.layout.y)}>{children}</View>
      </Animated.ScrollView>
      <Animated.View style={[st.slim, { paddingTop: insets.top, backgroundColor: field === color.wall ? 'rgba(244, 246, 251, 0.96)' : field, borderBottomWidth: 1, borderBottomColor: color.line, pointerEvents: 'none' }, slim]}>
        <View style={[st.page, { height: 46, justifyContent: 'center', paddingHorizontal: gutter }]}>
          <Txt v="head" numberOfLines={1} c={field === color.ink ? color.paper : color.ink}>{title}</Txt>
        </View>
      </Animated.View>
    </View>
  );
}

const st = StyleSheet.create({
  page: { width: '100%', maxWidth, alignSelf: 'center' },
  slim: { position: 'absolute', left: 0, right: 0, top: 0 },
});
