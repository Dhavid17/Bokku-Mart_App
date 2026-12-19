import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { IconButton, Txt } from '@bokku/shared/kit';
import { color, gutter } from '@bokku/shared/theme';
import { maxWidth } from './shelf';

/** A plain page that sits on top of the tabs: back button, title, content, optional dock. */
export function Page({ title, note, children, dock }: { title?: string; note?: string; children: ReactNode; dock?: ReactNode }) {
  const { top, bottom } = useSafeAreaInsets();
  const foot = Math.max(bottom, 12);
  return (
    <View style={{ flex: 1, backgroundColor: color.paper }}>
      <ScrollView keyboardShouldPersistTaps="handled" automaticallyAdjustKeyboardInsets contentContainerStyle={{ paddingBottom: foot + (dock ? 88 : 24) }}>
        <View style={{ backgroundColor: color.yellow, paddingTop: top + 8, paddingBottom: 22 }}>
          <View style={{ width: '100%', maxWidth, alignSelf: 'center', paddingHorizontal: gutter }}>
            <IconButton name="back" label="Back" bg={color.paper} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} />
            {!!title && <Txt v="display" accessibilityRole="header" style={{ marginTop: 16 }}>{title}</Txt>}
            {!!note && <Txt style={{ marginTop: 8 }}>{note}</Txt>}
          </View>
        </View>
        <View style={{ width: '100%', maxWidth, alignSelf: 'center', paddingHorizontal: gutter, paddingTop: 18 }}>{children}</View>
      </ScrollView>
      {!!dock && (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: color.paper, paddingTop: 10, paddingBottom: foot, paddingHorizontal: gutter }}>
          <View style={{ width: '100%', maxWidth: maxWidth - gutter * 2, alignSelf: 'center' }}>{dock}</View>
        </View>
      )}
    </View>
  );
}
