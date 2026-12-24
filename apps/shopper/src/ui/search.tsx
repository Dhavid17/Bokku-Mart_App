import { router } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { BackHandler, KeyboardAvoidingView, Platform, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeIn, FadeOut, SlideInDown } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { product, type Product } from '@bokku/shared/catalog';
import { done, tick } from '@bokku/shared/feel';
import { plural } from '@bokku/shared/money';
import { readList, search } from '@/lib/reader';
import { useApp, useUi } from '@/state/store';
import { Button, IconButton, Press, Price, Txt } from '@bokku/shared/kit';
import { Pack } from '@bokku/shared/pack';
import { maxWidth } from './shelf';
import { color, font, gutter } from '@bokku/shared/theme';

const EXAMPLE = '2 bread, crate of eggs, indomie, 5kg rice';

function Found({ p, qty, right }: { p: Product; qty?: number; right?: React.ReactNode }) {
  return (
    <View style={s.found}>
      <Pack kind={p.kind} tone={p.tone} label={p.label} size={50} middle />
      <View style={{ flex: 1 }}>
        <Txt v="strong" numberOfLines={1}>{qty ? `${qty} ${p.name}` : p.name}</Txt>
        <Txt v="small" c={color.inkSoft}>{p.size}</Txt>
      </View>
      <Price n={p.price * (qty ?? 1)} size={24} />
      {right}
    </View>
  );
}

/** One box for both jobs: type one thing to search, or a whole list to fill the basket. */
export function Search() {
  const { bottom, top } = useSafeAreaInsets();
  const open = useUi((u) => u.open);
  const add = useApp((a) => a.add);
  const addMany = useApp((a) => a.addMany);
  const basket = useApp((a) => a.basket);
  const [q, setQ] = useState('');
  const box = useRef<React.ComponentRef<typeof TextInput>>(null);
  const close = () => open({ searching: false });

  // Wait for the sheet to be on screen, or the keyboard may not open.
  useEffect(() => {
    const t = setTimeout(() => box.current?.focus(), 160);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (Platform.OS === 'web') return;
    const b = BackHandler.addEventListener('hardwareBackPress', () => { close(); return true; });
    return () => b.remove();
  }, []);

  const read = useMemo(() => readList(q), [q]);
  const isList = read.length > 1 || (read[0]?.qty ?? 1) > 1;
  const hits = useMemo(() => {
    if (isList) return [];
    const plain = search(q).slice(0, 7);
    return plain.length || !read[0]?.product ? plain : [read[0].product];
  }, [q, isList, read]);

  const lines = useMemo(() => {
    const sum = new Map<string, number>();
    for (const r of read) if (r.product) sum.set(r.product.id, (sum.get(r.product.id) ?? 0) + r.qty);
    return [...sum].map(([id, qty]) => ({ id, qty }));
  }, [read]);
  const missed = read.filter((r) => !r.product);
  const cost = lines.reduce((t, l) => t + product(l.id).price * l.qty, 0);

  return (
    <Animated.View entering={FadeIn.duration(140)} exiting={FadeOut.duration(120)} style={[StyleSheet.absoluteFill, { backgroundColor: color.paper }]}>
      <KeyboardAvoidingView behavior="padding" style={[s.page, { paddingTop: top }]}>
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={s.results}>
          {!q.trim() && (
            <View>
              <Txt v="display">Type one thing, or your whole list</Txt>
              <Txt c={color.inkSoft} style={{ marginTop: 10, marginBottom: 18 }}>
                Paste it straight from WhatsApp. Write it how you say it.
              </Txt>
              <Press onPress={() => { tick(); setQ(EXAMPLE); }} accessibilityLabel={`Try the example: ${EXAMPLE}`} style={s.example}>
                <Txt v="strong">{EXAMPLE}</Txt>
              </Press>
            </View>
          )}
          {isList && lines.map((l) => <Found key={l.id} p={product(l.id)} qty={l.qty} />)}
          {isList && missed.length > 0 && (
            <Txt v="small" c={color.red} style={{ marginTop: 12 }}>
              We could not match {missed.map((m) => `"${m.text}"`).join(', ')}. Try another word for it.
            </Txt>
          )}
          {!isList && [...hits].reverse().map((p) => (
            <Press key={p.id} dip={0.99} accessibilityLabel={`${p.name}, ${p.size}`} onPress={() => { close(); router.push(`/product/${p.id}`); }}>
              <Found p={p} right={
                <View>
                  <IconButton name="plus" label={`Add ${p.short} to basket`} bg={color.blue} c={color.paper} size={40} onPress={() => { tick(); add(p.id); }} />
                  {!!basket[p.id] && <View style={s.count}><Txt v="ticket">{basket[p.id]}</Txt></View>}
                </View>
              } />
            </Press>
          ))}
          {!!q.trim() && !isList && !hits.length && (
            <Txt c={color.inkSoft}>Nothing called {`"${q.trim()}"`} on our shelves. Try a simpler word, like rice or soap.</Txt>
          )}
        </ScrollView>
        {isList && lines.length > 0 && (
          <Button
            label={`Add ${plural(lines.length, 'item')}`}
            price={cost}
            style={{ marginHorizontal: gutter, marginBottom: 10 }}
            onPress={() => { done(); addMany(lines, `${plural(lines.length, 'item')} from your list in the basket`); close(); router.navigate('/basket'); }}
          />
        )}
        <Animated.View entering={SlideInDown.duration(220)} style={[s.dock, { paddingBottom: Math.max(bottom, 12) }]}>
          <TextInput
            ref={box}
            multiline
            rows={q.length > 30 ? 2 : 1}
            value={q}
            onChangeText={setQ}
            placeholder="Search or write a list"
            placeholderTextColor={color.inkSoft}
            accessibilityLabel="Search, or write a shopping list"
            autoCorrect={false}
            style={s.input}
          />
          <IconButton name="close" label="Close search" size={54} bg={color.ink} c={color.paper} onPress={close} />
        </Animated.View>
      </KeyboardAvoidingView>
    </Animated.View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, width: '100%', maxWidth, alignSelf: 'center' },
  results: { flexGrow: 1, justifyContent: 'flex-end', paddingHorizontal: gutter, paddingVertical: 16 },
  found: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, minHeight: 68 },
  example: { backgroundColor: color.paper, borderWidth: 1, borderColor: color.line, paddingHorizontal: 18, paddingVertical: 16, borderRadius: 20 },
  count: { position: 'absolute', right: -5, top: -5, minWidth: 20, height: 20, borderRadius: 10, paddingHorizontal: 5, backgroundColor: color.yellow, alignItems: 'center', justifyContent: 'center' },
  dock: { flexDirection: 'row', alignItems: 'flex-end', gap: 10, paddingHorizontal: gutter, paddingTop: 4 },
  input: { flex: 1, minHeight: 54, maxHeight: 130, borderRadius: 27, backgroundColor: color.paper, borderWidth: 1, borderColor: color.line, paddingHorizontal: 20, paddingTop: 16, paddingBottom: 14, fontFamily: font.semi, fontSize: 17, color: color.ink },
});
