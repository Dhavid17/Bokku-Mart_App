import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, Text, View, type PressableProps, type StyleProp, type TextProps, type ViewStyle } from 'react-native';
import Animated, { Easing, FadeIn, FadeInDown, LinearTransition, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withSpring, withTiming } from 'react-native-reanimated';
import Svg, { Path } from 'react-native-svg';

import { digits, naira } from './money';
import { justSwiped, tick } from './feel';
import { color, font, glow, radius, soft, type } from './theme';

export function Txt({ v = 'body', c = color.ink, style, ...p }: TextProps & { v?: keyof typeof type; c?: string }) {
  return <Text maxFontSizeMultiplier={1.35} {...p} style={[type[v], { color: c }, style]} />;
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

type PressProps = Omit<PressableProps, 'style'> & { style?: StyleProp<ViewStyle>; dip?: number };

export function Press({ style, dip = 0.97, onPress, onPressIn, onPressOut, disabled, ...p }: PressProps) {
  const s = useSharedValue(1);
  const still = useReducedMotion();
  const anim = useAnimatedStyle(() => ({ transform: [{ scale: s.value }] }));
  return (
    <AnimatedPressable
      accessibilityRole="button"
      disabled={disabled}
      // Fades the button and its contents as one picture, so nothing shows through.
      needsOffscreenAlphaCompositing={!!disabled}
      onPress={(e) => { if (!justSwiped()) onPress?.(e); }}
      onPressIn={(e) => { if (!still) s.value = withTiming(dip, { duration: 90 }); onPressIn?.(e); }}
      onPressOut={(e) => { s.value = withSpring(1, { damping: 14, stiffness: 320 }); onPressOut?.(e); }}
      {...p}
      style={[style, disabled ? { opacity: 0.45 } : null, anim]}
    />
  );
}

/** Counts up to a new number in about half a second, so a change is seen, not just shown. */
export function useRoll(n: number, on = true): number {
  const still = useReducedMotion();
  const [shown, setShown] = useState(n);
  const from = useRef(n);
  useEffect(() => {
    if (!on || still || from.current === n) { from.current = n; setShown(n); return; }
    const a = from.current, start = Date.now(), long = 650;
    let f = 0;
    const step = () => {
      const t = Math.min(1, (Date.now() - start) / long);
      const e = 1 - Math.pow(1 - t, 3);
      setShown(Math.round(a + (n - a) * e));
      if (t < 1) f = requestAnimationFrame(step); else from.current = n;
    };
    f = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(f); from.current = n; };
  }, [n, on, still]);
  return shown;
}

export function Price({ n, size = 28, c = color.ink, roll = false }: { n: number; size?: number; c?: string; roll?: boolean }) {
  const shown = useRoll(n, roll);
  return (
    <View accessible accessibilityLabel={`${digits(n)} naira`} style={{ flexDirection: 'row', alignItems: 'flex-start' }}>
      <Text allowFontScaling={false} style={{ fontFamily: font.bold, fontSize: size * 0.5, lineHeight: size * 0.82, color: c, marginRight: size * 0.05, opacity: 0.85 }}>₦</Text>
      <Text allowFontScaling={false} numberOfLines={1} style={{ fontFamily: font.price, fontSize: size, lineHeight: size * 1.08, letterSpacing: -size * 0.035, color: c, fontVariant: ['tabular-nums'] }}>
        {digits(shown)}
      </Text>
    </View>
  );
}

/** Content that rises gently into place. `i` staggers a list, one beat per item. */
export function Rise({ i = 0, children, style }: { i?: number; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <Animated.View entering={FadeInDown.delay(Math.min(i, 10) * 45).duration(420).springify().damping(20).stiffness(180)} layout={LinearTransition.springify().damping(22)} style={style}>
      {children}
    </Animated.View>
  );
}

export function Fade({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  return <Animated.View entering={FadeIn.duration(300)} style={style}>{children}</Animated.View>;
}

/** A white card on the cloud. `tone` dark gives the one Midnight card a screen may have. */
export function Card({ children, style, tone = 'paper' }: { children: ReactNode; style?: StyleProp<ViewStyle>; tone?: 'paper' | 'night' | 'blue' | 'tint' }) {
  const bg = { paper: color.paper, night: color.ink, blue: color.blue, tint: color.blueSoft }[tone];
  return <View style={[k.card, { backgroundColor: bg }, tone === 'paper' && soft, style]}>{children}</View>;
}

export function Button({ label, price, tone = 'blue', style, ...p }: PressProps & { label: string; price?: number; tone?: 'blue' | 'ink' | 'yellow' | 'quiet' }) {
  const bg = { blue: color.blue, ink: color.ink, yellow: color.yellow, quiet: color.blueSoft }[tone];
  const fg = tone === 'yellow' ? color.ink : tone === 'quiet' ? color.blue : color.paper;
  return (
    <Press {...p} accessibilityLabel={price === undefined ? label : `${label}, ${naira(price)}`}
      style={[k.button, { backgroundColor: bg, justifyContent: price === undefined ? 'center' : 'space-between' }, tone === 'blue' && !p.disabled && glow, style]}>
      <Txt v="head" c={fg} numberOfLines={1} adjustsFontSizeToFit style={{ flexShrink: 1 }}>{label}</Txt>
      {price !== undefined && <Price n={price} size={22} c={fg} />}
    </Press>
  );
}

const glyphs = {
  plus: 'M12 5v14M5 12h14',
  minus: 'M5 12h14',
  close: 'M6 6l12 12M18 6L6 18',
  back: 'M14.500 5l-7 7 7 7',
  search: 'M10.500 4a6.500 6.500 0 1 0 0 13 6.500 6.500 0 0 0 0-13zM15.300 15.300L20 20',
  check: 'M5 12.500l4.500 4.500L19 7.500',
  down: 'M6 9.500l6 6 6-6',
  menu: 'M4 8h16M4 16h10',
  bell: 'M6 16.500V11a6 6 0 0 1 12 0v5.500M4 16.500h16M10.500 20h3',
  share: 'M12 15V4M8 7.500L12 4l4 3.500M5 12v7.500h14V12',
  bin: 'M5 7h14M10 7V4.500h4V7M7 7l1 12.500h8L17 7',
} as const;

export function Glyph({ name, size = 22, c = color.ink, w = 2.5 }: { name: keyof typeof glyphs; size?: number; c?: string; w?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Path d={glyphs[name]} stroke={c} strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" fill="none" />
    </Svg>
  );
}

export function IconButton({ name, label, bg = color.blueSoft, c = color.ink, size = 44, style, ...p }: PressProps & { name: keyof typeof glyphs; label: string; bg?: string; c?: string; size?: number }) {
  return (
    <Press hitSlop={6} {...p} accessibilityLabel={label} dip={0.9} style={[{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, alignItems: 'center', justifyContent: 'center' }, style]}>
      <Glyph name={name} c={c} size={size * 0.5} />
    </Press>
  );
}

export function Stepper({ qty, name, onChange, words }: { qty: number; name: string; onChange: (n: number) => void; words?: string }) {
  return (
    <View style={k.stepper}>
      <IconButton name={qty === 1 && !words ? 'bin' : 'minus'} label={`Less ${name}`} size={38} bg={color.paper} onPress={() => { tick(); onChange(qty - 1); }} />
      <Txt v="strong" numberOfLines={1} style={{ minWidth: 24, textAlign: 'center', fontVariant: ['tabular-nums'] }} accessibilityLabel={`${qty} ${name}`}>{words ?? qty}</Txt>
      <IconButton name="plus" label={`More ${name}`} size={38} bg={color.paper} onPress={() => { tick(); onChange(qty + 1); }} />
    </View>
  );
}

export function Toggle({ title, note, on, onChange }: { title: string; note: string; on: boolean; onChange: (v: boolean) => void }) {
  const knob = useAnimatedStyle(() => ({ transform: [{ translateX: withSpring(on ? 22 : 0, { damping: 20, stiffness: 320 }) }] }), [on]);
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: on }} aria-checked={on} accessibilityLabel={title} onPress={() => { tick(); onChange(!on); }} style={k.toggle}>
      <View style={{ flex: 1 }}>
        <Txt v="strong">{title}</Txt>
        <Txt v="small" c={color.inkSoft} style={{ marginTop: 2 }}>{note}</Txt>
      </View>
      <View style={[k.track, { backgroundColor: on ? color.blue : '#CBD0E2' }]}>
        <Animated.View style={[k.knob, knob]} />
      </View>
    </Pressable>
  );
}

export const Gap = ({ h }: { h: number }) => <View style={{ height: h }} />;
export const Rule = () => <View style={{ height: StyleSheet.hairlineWidth * 2, backgroundColor: color.line }} />;
export const Row = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) => (
  <View style={[{ flexDirection: 'row', alignItems: 'center' }, style]}>{children}</View>
);

const k = StyleSheet.create({
  button: { minHeight: 54, borderRadius: radius.pill, paddingHorizontal: 24, flexDirection: 'row', alignItems: 'center', gap: 14 },
  card: { borderRadius: radius.card, padding: 18 },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: color.blueSoft, borderRadius: 24, padding: 4 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 16, paddingVertical: 14, minHeight: 64 },
  track: { width: 52, height: 30, borderRadius: 15, padding: 3 },
  knob: { width: 24, height: 24, borderRadius: 12, backgroundColor: color.paper },
});

/** A small dot whose ring spreads out a few times when it appears: this is live, right now. */
export function Pulse({ c = '#2FBF71', size = 9 }: { c?: string; size?: number }) {
  const t = useSharedValue(0);
  const still = useReducedMotion();
  useEffect(() => {
    if (!still) t.value = withRepeat(withTiming(1, { duration: 1500, easing: Easing.out(Easing.quad) }), 4, false);
  }, [still]);
  const ring = useAnimatedStyle(() => ({ opacity: 0.55 * (1 - t.value), transform: [{ scale: 1 + t.value * 1.6 }] }));
  return (
    <View style={{ width: size, height: size }}>
      <Animated.View style={[StyleSheet.absoluteFill, { borderRadius: size, backgroundColor: c }, ring]} />
      <View style={{ width: size, height: size, borderRadius: size, backgroundColor: c }} />
    </View>
  );
}
