import { CameraView, useCameraPermissions, type BarcodeScanningResult } from 'expo-camera';
import { router, useIsFocused } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { useEffect, useRef, useState } from 'react';
import { Keyboard, KeyboardAvoidingView, Linking, Platform, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeIn, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { maybeProduct, product, productByBarcode, type Product } from '@bokku/shared/catalog';
import { count, total } from '@bokku/shared/budget';
import { done } from '@bokku/shared/feel';
import { plural } from '@bokku/shared/money';
import { live } from '@bokku/shared/server';
import { search } from '@/lib/reader';
import { useApp, useUi } from '@/state/store';
import { Button, Glyph, Press, Price, Row, Stepper, Txt } from '@bokku/shared/kit';
import { Meter } from '@bokku/shared/meter';
import { Pack } from '@bokku/shared/pack';
import { barShrink, useFoot } from '@/ui/screen';
import { maxWidth } from '@/ui/shelf';
import { color, font, gutter } from '@bokku/shared/theme';

const tryThese = ['bread', 'rice5', 'milkpowder'];

export default function Scan() {
  const { top } = useSafeAreaInsets();
  const under = useFoot();
  const focused = useIsFocused();
  const { basket, budget, add, setQty, learned, learn } = useApp();
  const [teach, setTeach] = useState('');
  const typing = useUi((u) => u.typing);
  const [permission, ask] = useCameraPermissions();
  const [last, setLast] = useState<Product | null>(null);
  const [unknown, setUnknown] = useState('');
  const [typed, setTyped] = useState<string | null>(null);
  const seen = useRef({ code: '', at: 0 });

  useEffect(() => { if (focused) barShrink.value = 0; }, [focused]);
  useEffect(() => { if (typing) setTyped(''); }, [typing]);

  const take = (code: string) => {
    const p = productByBarcode(code) ?? maybeProduct(learned[code] ?? '');
    setUnknown(p ? '' : code);
    setTeach('');
    if (!p) return;
    done();
    add(p.id);
    setLast(p);
  };
  const onScan = ({ data }: BarcodeScanningResult) => {
    const now = Date.now();
    // The camera reports the same label many times a second. Count it once every two seconds.
    // Wait while someone is telling us what the last one was.
    if (unknown && !live) return;
    if (data === seen.current.code && now - seen.current.at < 2000) { seen.current.at = now; return; }
    seen.current = { code: data, at: now };
    take(data);
  };

  const camera = Platform.OS !== 'web' && permission?.granted;
  const n = count(basket);
  const qty = last ? basket[last.id] ?? 0 : 0;

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: color.ink }}>
      {focused && <StatusBar style="light" />}
      {camera && focused && (
        <CameraView style={StyleSheet.absoluteFill} facing="back" barcodeScannerSettings={{ barcodeTypes: ['ean13', 'ean8', 'upc_a', 'upc_e', 'code128'] }} onBarcodeScanned={onScan} />
      )}
      <View style={[s.page, { paddingTop: top + 18, flex: 1 }]}>
        {camera ? (
          <>
            <Txt v="title" c={color.paper} style={s.onCamera}>Point at the barcode</Txt>
            <View style={s.window}>
              <View style={[s.corner, { left: 0, top: 0, borderLeftWidth: 5, borderTopWidth: 5, borderTopLeftRadius: 16 }]} />
              <View style={[s.corner, { right: 0, top: 0, borderRightWidth: 5, borderTopWidth: 5, borderTopRightRadius: 16 }]} />
              <View style={[s.corner, { left: 0, bottom: 0, borderLeftWidth: 5, borderBottomWidth: 5, borderBottomLeftRadius: 16 }]} />
              <View style={[s.corner, { right: 0, bottom: 0, borderRightWidth: 5, borderBottomWidth: 5, borderBottomRightRadius: 16 }]} />
            </View>
          </>
        ) : (
          <View style={{ paddingHorizontal: gutter, flex: 1, justifyContent: 'center', gap: 16 }}>
            <Txt v="display" c={color.paper}>Scan as you shop, skip the queue</Txt>
            {Platform.OS === 'web' ? (
              <Txt c={color.paper}>The camera works on the phone app. Tap a pack to try it here.</Txt>
            ) : (
              <>
                <Txt c={color.paper}>We use the camera only to read barcodes. No photos are kept.</Txt>
                <Button
                  tone="yellow"
                  label={permission && !permission.canAskAgain ? 'Open phone settings' : 'Turn on the camera'}
                  onPress={() => (permission && !permission.canAskAgain ? Linking.openSettings() : ask())}
                />
                <Txt c={color.paper}>Or tap a pack to try it.</Txt>
              </>
            )}
            <Row style={{ justifyContent: 'space-between' }}>
              {tryThese.map((id) => {
                const p = product(id);
                return (
                  <Press key={id} dip={0.92} accessibilityLabel={`Scan ${p.short}`} onPress={() => take(p.barcode)}>
                    <Pack kind={p.kind} tone={p.tone} label={p.label} size={100} />
                  </Press>
                );
              })}
            </Row>
          </View>
        )}
      </View>

      <View style={[s.sheet, { paddingBottom: under }]}>
        <View style={s.page}>
          {typed !== null ? (
            <Row style={{ gap: 10, paddingHorizontal: gutter }}>
              <TextInput
                autoFocus
                value={typed}
                onChangeText={(t) => setTyped(t.replace(/\D/g, '').slice(0, 13))}
                keyboardType="number-pad"
                placeholder="Number under the barcode"
                placeholderTextColor={color.inkSoft}
                accessibilityLabel="Barcode number"
                style={s.input}
              />
              <Button tone="ink" label={typed ? 'Add' : 'Cancel'} onPress={() => { if (typed) take(typed); setTyped(null); }} />
            </Row>
          ) : unknown && !live ? null : last && qty > 0 ? (
            <Animated.View key={last.id} entering={FadeIn.duration(140)} style={s.last}>
              <Animated.View entering={ZoomIn.duration(200)}><Pack kind={last.kind} tone={last.tone} label={last.label} size={60} middle /></Animated.View>
              <View style={{ flex: 1 }}>
                <Txt v="strong" numberOfLines={1}>{last.name}</Txt>
                <Price n={last.price} size={25} />
              </View>
              <Stepper qty={qty} name={last.short} onChange={(q) => setQty(last.id, q)} />
            </Animated.View>
          ) : (
            <Press dip={0.98} onPress={() => setTyped('')} style={{ paddingHorizontal: gutter, minHeight: 44, justifyContent: 'center' }}>
              <Txt v="strong" style={{ textDecorationLine: 'underline' }}>Barcode torn? Type the number</Txt>
            </Press>
          )}
          {!!unknown && typed === null && (
            live ? (
              <Txt v="small" c={color.red} style={{ paddingHorizontal: gutter, marginTop: 4 }}>Barcode {unknown} is not on our list. Ask at the till for this one.</Txt>
            ) : (
              <View style={{ paddingHorizontal: gutter, gap: 8, marginTop: 4 }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Txt v="head">New barcode. What is it?</Txt>
                  <Press hitSlop={10} onPress={() => setUnknown('')} style={{ paddingVertical: 8 }}><Txt v="strong" style={{ textDecorationLine: 'underline' }}>Skip</Txt></Press>
                </Row>
                <TextInput value={teach} onChangeText={setTeach} placeholder="Rice, milk, soap" placeholderTextColor={color.inkSoft} accessibilityLabel="What is this product" autoCorrect={false} style={s.teach} />
                {(teach.trim() ? search(teach) : ['milkpowder', 'noodle', 'soap'].map(product)).slice(0, 3).map((p) => (
                  <Press key={p.id} dip={0.99} accessibilityLabel={`It is ${p.name}, ${p.size}`} onPress={() => { const code = unknown; learn(code, p.id); done(); add(p.id); setLast(p); setUnknown(''); Keyboard.dismiss(); }} style={s.guess}>
                    <Pack kind={p.kind} tone={p.tone} label={p.label} size={40} middle />
                    <Txt v="strong" style={{ flex: 1 }} numberOfLines={1}>{p.name}, {p.size}</Txt>
                    <Price n={p.price} size={21} />
                  </Press>
                ))}
              </View>
            )
          )}
          {!!budget && <View style={{ paddingHorizontal: gutter, marginTop: 12 }}><Meter spent={total(basket)} budget={budget} /></View>}
          {n > 0 && !unknown && (
            <Press accessibilityLabel={`Basket, ${plural(n, 'item')}`} onPress={() => router.navigate('/basket')} style={s.sum}>
              <Txt v="head" c={color.paper} style={{ flex: 1 }}>{plural(n, 'item')}</Txt>
              <Price n={total(basket)} size={22} c={color.yellow} roll />
              <View style={{ transform: [{ rotate: '180deg' }] }}><Glyph name="back" c={color.paper} /></View>
            </Press>
          )}
        </View>
      </View>
    </KeyboardAvoidingView>
  );
}

const s = StyleSheet.create({
  page: { width: '100%', maxWidth, alignSelf: 'center' },
  onCamera: { paddingHorizontal: gutter, textAlign: 'center', textShadowColor: 'rgba(11,26,94,0.8)', textShadowRadius: 10 },
  window: { flex: 1, maxHeight: 210, marginHorizontal: 44, marginTop: 44 },
  corner: { position: 'absolute', width: 44, height: 44, borderColor: color.yellow, borderRadius: 6 },
  sheet: { backgroundColor: color.wall, paddingTop: 16, borderTopLeftRadius: 28, borderTopRightRadius: 28, marginTop: -24 },
  last: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: gutter },
  teach: { height: 54, borderRadius: 999, borderWidth: 1, borderColor: color.line, backgroundColor: color.paper, paddingHorizontal: 16, fontFamily: font.semi, fontSize: 17, color: color.ink },
  guess: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: color.paper, borderRadius: 16, paddingHorizontal: 12, minHeight: 50 },
  input: { flex: 1, minWidth: 0, height: 54, borderRadius: 999, borderWidth: 1, borderColor: color.line, backgroundColor: color.paper, paddingHorizontal: 16, fontFamily: font.semi, fontSize: 17, color: color.ink },
  sum: { marginHorizontal: gutter, marginTop: 12, backgroundColor: color.ink, borderRadius: 999, minHeight: 56, paddingLeft: 20, paddingRight: 12, flexDirection: 'row', alignItems: 'center', gap: 8 },
});
