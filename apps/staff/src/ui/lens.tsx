import { CameraView, useCameraPermissions, type BarcodeType } from 'expo-camera';
import { useRef } from 'react';
import { Linking, Platform, StyleSheet, View } from 'react-native';

import { Button, Txt } from '@bokku/shared/kit';
import { color, gutter } from '@bokku/shared/theme';

/** Camera with permission handling. Reports one code at a time, not thirty a second. */
export function Lens({ types, paused, onCode, why }: { types: BarcodeType[]; paused?: boolean; onCode: (c: string) => void; why: string }) {
  const [permission, ask] = useCameraPermissions();
  const seen = useRef({ code: '', at: 0 });
  if (Platform.OS === 'web' || !permission?.granted) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', paddingHorizontal: gutter, gap: 14 }}>
        <Txt v="title" c={color.paper}>{Platform.OS === 'web' ? 'The camera works on the phone app' : why}</Txt>
        {Platform.OS !== 'web' && (
          <Button tone="yellow" label={permission && !permission.canAskAgain ? 'Open phone settings' : 'Turn on the camera'}
            onPress={() => (permission && !permission.canAskAgain ? Linking.openSettings() : ask())} />
        )}
      </View>
    );
  }
  return (
    <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: types }}
      onBarcodeScanned={paused ? undefined : ({ data }) => {
        const now = Date.now();
        if (data === seen.current.code && now - seen.current.at < 2500) { seen.current.at = now; return; }
        seen.current = { code: data, at: now };
        onCode(data);
      }} />
  );
}
