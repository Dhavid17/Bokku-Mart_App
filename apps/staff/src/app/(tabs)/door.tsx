import { router, useIsFocused } from 'expo-router';
import { useEffect, useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { product } from '@bokku/shared/catalog';
import { done, thud } from '@bokku/shared/feel';
import { Button, Glyph, Txt } from '@bokku/shared/kit';
import { digits, naira, plural } from '@bokku/shared/money';
import { itemsToCheck, readPass } from '@bokku/shared/pass';
import { live } from '@bokku/shared/server';
import { store } from '@bokku/shared/stores';
import { color, font, gutter } from '@bokku/shared/theme';
import { useStaff } from '@/lib/store';
import type { Check } from '@/lib/types';
import { page } from '@/ui/frame';
import { Lens } from '@/ui/lens';

const GREEN = '#0A6B3B';
const clock = (t: number) => new Date(t).toLocaleTimeString('en-GB', { hour: 'numeric', minute: '2-digit', hour12: true });

// Big words first. The colour only backs them up.
const words = (c: Check): [string, string] => {
  switch (c.result) {
    case 'ok': return c.mode === 'collect' ? ['Hand it over', `${plural(c.bags ?? 1, 'bag')}, paid ${naira(c.total ?? 0)}`] : ['Let them go', `Paid ${naira(c.total ?? 0)}`];
    case 'used': return ['Stop. Already used', c.usedAt ? `This pass was used at ${clock(c.usedAt)}.` : 'This pass was used before.'];
    case 'expired': return ['Stop. Too old', 'This pass ended. Send them to the till.'];
    case 'other store': return ['Stop. Wrong store', c.storeId ? `This was paid at ${store(c.storeId).name}.` : 'This was paid at another store.'];
    case 'to pack': return ['New order to pack', 'It is on the packing list now. Pack it, then scan this pass again.'];
    case 'not ready': return ['Not packed yet', 'Ask them to wait. We are still packing this order.'];
    default: return ['Stop. Not a pass', live ? 'We do not know this code. Send them to the till.' : 'If it came from the shopper app, scan the square code. Typed codes need the live server.'];
  }
};

export default function Door() {
  const { top } = useSafeAreaInsets();
  const focused = useIsFocused();
  const check = useStaff((s) => s.check);
  const say = useStaff((s) => s.say);
  const checks = useStaff((s) => s.checks);
  // The phone owns this text box. React only listens, so fast typing on a slow phone never loses a letter.
  // It empties by itself, because the result screen replaces it.
  const [box, setTyped] = useState('');
  const typed = box.toUpperCase().replace(/[^A-Z2-9]/g, '').slice(0, 6);
  const [got, setGot] = useState<(Check & { code: string }) | null>(null);
  const [busy, setBusy] = useState(false);

  const incoming = useStaff((s) => s.incoming);
  useEffect(() => {
    if (!incoming) return;
    useStaff.setState({ incoming: null });
    void look(incoming, true);
  }, [incoming]);

  const look = async (text: string, force = false) => {
    if (!force && (busy || got)) return;
    setBusy(true);
    try {
      const r = await check(text);
      useStaff.setState({ toast: null });
      if (r.result === 'ok') done(); else thud();
      setGot({ ...r, code: readPass(text)?.code ?? text.slice(0, 6).toUpperCase() });
      setTyped('');
    } catch (e) { say(e instanceof Error ? e.message : 'Try again.'); } finally { setBusy(false); }
  };

  if (got) {
    const ok = got.result === 'ok';
    const [title, note] = words(got);
    const spot = ok && got.mode === 'aisle' ? itemsToCheck(got.code, got.total ?? 0, got.lines ?? []) : [];
    const n = (got.lines ?? []).reduce((s, l) => s + l.qty, 0);
    return (
      <Animated.View entering={FadeIn.duration(90)} style={{ flex: 1, backgroundColor: ok ? GREEN : got.result === 'not ready' || got.result === 'to pack' ? color.ink : color.red }}>
        <ScrollView contentContainerStyle={[page, { paddingTop: top + 24, paddingHorizontal: gutter, paddingBottom: 20, gap: 14, flexGrow: 1 }]}>
          <Glyph name={ok || got.result === 'to pack' ? 'check' : 'close'} c={color.paper} size={84} w={3} />
          <Txt v="display" c={color.paper} accessibilityLiveRegion="assertive" style={{ fontSize: 52, lineHeight: 54 }}>{title}</Txt>
          <Txt v="title" c={color.paper}>{note}</Txt>
          {spot.length > 0 && (
            <View style={{ backgroundColor: color.paper, borderRadius: 14, padding: 16, marginTop: 8 }}>
              <Txt v="title">Look for {spot.length === 1 ? 'this one' : `these ${spot.length}`} first</Txt>
              {spot.map((l) => <Txt key={l.id} v="head" style={{ marginTop: 8 }}>{l.qty} {product(l.id).name}, {product(l.id).size}</Txt>)}
            </View>
          )}
          {ok && n > 0 && <Txt c={color.paper}>{plural(n, 'item')} on this pass.</Txt>}
        </ScrollView>
        <View style={{ paddingHorizontal: gutter, paddingBottom: 14 }}>
          <View style={[page, { gap: 10 }]}>
            {!live && got.result === 'other store' && got.storeId && (
              <Button label={`Work at ${store(got.storeId).name} instead`} tone="ink" onPress={() => { useStaff.setState({ storeId: got.storeId }); say(`This phone now works at ${store(got.storeId!).name}`); setGot(null); }} />
            )}
            {got.result === 'to pack' && <Button label="Open the order" onPress={() => { const c = got.code; setGot(null); router.push(`/order/${c}`); }} />}
            <Button tone="yellow" label="Next person" onPress={() => setGot(null)} style={{ minHeight: 68 }} />
          </View>
        </View>
      </Animated.View>
    );
  }

  const good = checks.filter((c) => c.result === 'ok').length;
  return (
    <View style={{ flex: 1, backgroundColor: color.ink }}>
      <View style={{ flex: 1 }}>
        {focused && <Lens types={['qr']} paused={busy} onCode={look} why="Scan passes at the door" />}
        <View style={{ position: 'absolute', top: top + 16, left: gutter, right: gutter, pointerEvents: 'none' }}>
          <Txt v="title" c={color.paper} style={{ textAlign: 'center' }}>Scan their pass</Txt>
        </View>
      </View>
      <View style={{ backgroundColor: color.wall, paddingHorizontal: gutter, paddingVertical: 18, borderTopLeftRadius: 28, borderTopRightRadius: 28, marginTop: -28 }}>
        <View style={[page, { gap: 10 }]}>
          <Txt v="strong">Code not scanning? Type the 6 letters</Txt>
          <View style={{ flexDirection: 'row', gap: 10 }}>
            <TextInput onChangeText={setTyped} maxLength={8} autoCapitalize="characters" autoCorrect={false}
              accessibilityLabel="Pass code" placeholder="ABC234" placeholderTextColor="#B5BAD0" onSubmitEditing={() => typed.length === 6 && look(typed)} style={st.input} />
            <Button label="Check" disabled={typed.length !== 6 || busy} onPress={() => look(typed)} />
          </View>
          {checks.length > 0 && <Txt v="small" c={color.inkSoft}>{digits(good)} let through, {digits(checks.length - good)} stopped on this phone</Txt>}
        </View>
      </View>
    </View>
  );
}

const st = StyleSheet.create({
  input: { flex: 1, minWidth: 0, height: 56, borderRadius: 999, borderWidth: 1, borderColor: color.line, backgroundColor: color.paper, paddingHorizontal: 18, fontFamily: font.heavy, fontSize: 24, letterSpacing: 4, color: color.ink },
});
