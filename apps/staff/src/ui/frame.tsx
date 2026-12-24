import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Aura } from '@bokku/shared/aura';
import { Rise, Txt } from '@bokku/shared/kit';
import { color, gutter } from '@bokku/shared/theme';

export const maxWidth = 620;
export const page = { width: '100%', maxWidth, alignSelf: 'center' } as const;

/** Staff pages: a Midnight header over the cloud floor, so nobody mistakes this for the shopper app. */
export function Frame({ title, note, left, children, dock }: { title: string; note?: string; left?: ReactNode; children: ReactNode; dock?: ReactNode }) {
  const { top, bottom } = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: color.wall }}>
      <View style={st.head}>
        <Aura tone="night" name="frame" />
        <View style={[page, { paddingHorizontal: gutter, gap: 4, paddingTop: top + 10 }]}>
          {left}
          <Rise><Txt v="display" c={color.paper} accessibilityRole="header">{title}</Txt></Rise>
          {!!note && <Txt v="small" c="#B8BEDA">{note}</Txt>}
        </View>
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 28 }}>
        <Rise i={1} style={[page, { paddingHorizontal: gutter, paddingTop: 8 }]}>{children}</Rise>
      </ScrollView>
      {!!dock && <View style={[st.dock, { paddingBottom: Math.max(bottom, 10) }]}><View style={page}>{dock}</View></View>}
    </View>
  );
}
const st = StyleSheet.create({
  head: { backgroundColor: color.ink, paddingBottom: 22, borderBottomLeftRadius: 28, borderBottomRightRadius: 28, overflow: 'hidden' },
  dock: { paddingHorizontal: gutter, paddingVertical: 10, backgroundColor: 'rgba(244, 246, 251, 0.96)' },
});
