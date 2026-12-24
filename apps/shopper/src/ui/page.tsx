import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Aura } from '@bokku/shared/aura';
import { IconButton, Rise, Txt } from '@bokku/shared/kit';
import { color, gutter, soft } from '@bokku/shared/theme';
import { maxWidth } from './shelf';

/** A plain page that sits on top of the tabs: back button, title, content, optional dock. */
export function Page({ title, note, children, dock }: { title?: string; note?: string; children: ReactNode; dock?: ReactNode }) {
  const { top, bottom } = useSafeAreaInsets();
  const foot = Math.max(bottom, 12);
  return (
    <View style={{ flex: 1, backgroundColor: color.wall }}>
      <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={{ paddingBottom: foot + (dock ? 96 : 28) }}>
        <View style={{ paddingTop: top + 8, paddingBottom: 18 }}>
          <Aura name="page" />
          <View style={{ width: '100%', maxWidth, alignSelf: 'center', paddingHorizontal: gutter }}>
            <IconButton name="back" label="Back" bg={color.paper} style={soft} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
            {!!title && <Rise><Txt v="display" accessibilityRole="header" style={{ marginTop: 18 }}>{title}</Txt></Rise>}
            {!!note && <Rise i={1}><Txt c={color.inkSoft} style={{ marginTop: 6 }}>{note}</Txt></Rise>}
          </View>
        </View>
        <Rise i={2} style={{ width: '100%', maxWidth, alignSelf: 'center', paddingHorizontal: gutter, paddingTop: 6 }}>{children}</Rise>
      </ScrollView>
      {!!dock && (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(244, 246, 251, 0.94)', paddingTop: 10, paddingBottom: foot, paddingHorizontal: gutter }}>
          <View style={{ width: '100%', maxWidth: maxWidth - gutter * 2, alignSelf: 'center' }}>{dock}</View>
        </View>
      )}
    </View>
  );
}
