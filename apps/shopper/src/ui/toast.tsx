import { usePathname } from 'expo-router';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeInDown, FadeOutDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useApp } from '@/state/store';
import { Press, Txt } from '@bokku/shared/kit';
import { color, gutter, lift } from '@bokku/shared/theme';

export function Toast() {
  const { bottom } = useSafeAreaInsets();
  const path = usePathname();
  const toast = useApp((s) => s.toast);
  const hush = useApp((s) => s.hush);
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => hush(toast.key), toast.undo ? 6000 : 3200);
    return () => clearTimeout(t);
  }, [toast?.key]);
  if (!toast) return null;
  return (
    <View style={[s.wrap, { bottom: Math.max(bottom, 12) + (path === '/basket' ? 152 : 78) }]}>
      <Animated.View key={toast.key} entering={FadeInDown.springify().damping(16)} exiting={FadeOutDown.duration(160)} accessibilityLiveRegion="polite" style={[s.toast, lift]}>
        <Txt v="strong" c={color.paper} style={{ flex: 1 }}>{toast.text}</Txt>
        {toast.undo && (
          <Press hitSlop={10} onPress={() => { toast.undo?.(); hush(); }} style={{ paddingVertical: 8 }}>
            <Txt v="strong" c={color.yellow}>Undo</Txt>
          </Press>
        )}
      </Animated.View>
    </View>
  );
}
const s = StyleSheet.create({
  wrap: { position: 'absolute', left: gutter, right: gutter, alignItems: 'center', pointerEvents: 'box-none' },
  toast: { width: '100%', maxWidth: 520, backgroundColor: color.ink, borderRadius: 999, paddingHorizontal: 18, minHeight: 54, flexDirection: 'row', alignItems: 'center', gap: 14 },
});
