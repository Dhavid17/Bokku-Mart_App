import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Txt } from '@bokku/shared/kit';
import { color, gutter } from '@bokku/shared/theme';

export const maxWidth = 620;
export const page = { width: '100%', maxWidth, alignSelf: 'center' } as const;

/** Staff pages: blue header, white floor, so nobody mistakes this for the shopper app. */
export function Frame({ title, note, left, children, dock }: { title: string; note?: string; left?: ReactNode; children: ReactNode; dock?: ReactNode }) {
  const { top, bottom } = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: color.paper }}>
      <View style={{ backgroundColor: color.blue, paddingTop: top + 10, paddingBottom: 18, borderBottomWidth: 5, borderBottomColor: color.blueDeep }}>
        <View style={[page, { paddingHorizontal: gutter, gap: 4 }]}>
          {left}
          <Txt v="display" c={color.paper} accessibilityRole="header">{title}</Txt>
          {!!note && <Txt c={color.paper}>{note}</Txt>}
        </View>
      </View>
      <ScrollView contentContainerStyle={{ paddingBottom: 28 }}>
        <View style={[page, { paddingHorizontal: gutter, paddingTop: 8 }]}>{children}</View>
      </ScrollView>
      {!!dock && <View style={[st.dock, { paddingBottom: Math.max(bottom, 10) }]}><View style={page}>{dock}</View></View>}
    </View>
  );
}
const st = StyleSheet.create({ dock: { paddingHorizontal: gutter, paddingVertical: 10, backgroundColor: color.paper, borderTopWidth: 2, borderTopColor: color.line } });
