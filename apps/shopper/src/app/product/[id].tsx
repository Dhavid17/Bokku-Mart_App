import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { betterSize, maybeProduct } from '@bokku/shared/catalog';
import { done, tick } from '@bokku/shared/feel';
import { naira } from '@bokku/shared/money';
import { account, ask } from '@bokku/shared/server';
import { go } from '@/lib/go';
import { allow } from '@/lib/notices';
import { leftWords } from '@/lib/refill';
import { useApp, useForecast } from '@/state/store';
import { Button, Gap, Glyph, IconButton, Press, Price, Rise, Row, Stepper, Txt } from '@bokku/shared/kit';
import { Aura } from '@bokku/shared/aura';
import { Float } from '@bokku/shared/float';
import { Pack } from '@bokku/shared/pack';
import { maxWidth, usePage } from '@/ui/shelf';
import { color, gutter, radius, soft } from '@bokku/shared/theme';

const back = () => (router.canGoBack() ? router.back() : router.replace('/'));

export default function ProductPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { top, bottom } = useSafeAreaInsets();
  const page = usePage();
  const { basket, add, setQty, watches, watch, say, stock, bellFor, bell, storeId } = useApp();
  const f = useForecast().find((x) => x.id === id);
  const p = maybeProduct(id);

  if (!p) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: gutter, gap: 16 }}>
        <Txt v="display">We no longer stock this</Txt>
        <Button label="Back to the shop" onPress={() => router.replace('/')} />
      </View>
    );
  }

  const better = betterSize(p);
  const qty = basket[p.id] ?? 0;
  const level = stock[p.id] ?? 'plenty';
  const ring = async () => {
    const on = !bellFor[p.id];
    tick();
    bell(p.id);
    if (await account.signedIn()) await ask('watch_stock', { p_store: storeId, p_product: p.id, p_on: on }).catch(() => {});
    if (on) await allow();
    say(on ? `We will tell you when ${p.short} is back` : 'Alert removed');
  };
  const per = p.price / p.amount;
  const targets = [0.95, 0.9, 0.85].map((x) => Math.floor((p.price * x) / 10) * 10);

  return (
    <View style={{ flex: 1, backgroundColor: color.wall }}>
      <ScrollView contentContainerStyle={{ paddingBottom: Math.max(bottom, 12) + 92 }} showsVerticalScrollIndicator={false}>
        <View style={{ paddingTop: top + 8, paddingBottom: 8 }}>
          <Aura name="product" />
          <View style={[s.page, { paddingHorizontal: gutter }]}>
            <IconButton name="back" label="Back" bg={color.paper} style={soft} onPress={back} />
          </View>
          <View style={{ alignItems: 'center', marginTop: -10 }}>
            <Float lift={10}><Pack kind={p.kind} tone={p.tone} label={p.label} size={Math.min(page * 0.56, 260)} /></Float>
            <View style={s.shadow} />
          </View>
        </View>
        <View style={s.page}>
          <Rise style={[s.ticket, soft]}>
            <Txt v="small" c={color.inkSoft}>{p.name}</Txt>
            <Price n={p.price} size={48} roll />
            <Txt v="small" c={color.inkSoft} style={{ marginTop: 2 }}>
              {p.amount === 1 ? p.size : `${p.size}, ${naira(per)} per ${p.unit}`}
            </Txt>
          </Rise>

          <View style={{ paddingHorizontal: gutter, gap: 28, paddingTop: 26 }}>
            {level !== 'plenty' && (
              <View>
                <Txt v="title" accessibilityRole="header">{level === 'none' ? 'Finished at your store today' : 'Only a few left today'}</Txt>
                <Txt style={{ marginTop: 4 }}>{level === 'none' ? 'Ask us to tell you when it is back, or pick another store.' : 'Order it now and we will pack it before it goes.'}</Txt>
              </View>
            )}
            {better && (
              <Press dip={0.99} onPress={() => { tick(); router.replace(`/product/${better.other.id}`); }} style={s.better}>
                <Pack kind={better.other.kind} tone={better.other.tone} label={better.other.label} size={56} middle />
                <View style={{ flex: 1 }}>
                  <Txt v="strong">{better.other.size} costs {naira(better.savedPerUnit)} less per {p.unit}</Txt>
                  <Txt v="small" c={color.inkSoft}>{naira(better.other.price)} in total</Txt>
                </View>
              </Press>
            )}
            {f && (
              <View>
                <Txt v="title" accessibilityRole="header">At home</Txt>
                <Txt style={{ marginTop: 4 }}>{leftWords(f.daysLeft)}. You buy {f.usualQty} every {f.everyDays === 1 ? 'day' : `${f.everyDays} days`}.</Txt>
              </View>
            )}
            <View>
              <Txt v="title" accessibilityRole="header">Tell me when it drops to</Txt>
              <Gap h={12} />
              <Row style={{ gap: 8 }}>
                {targets.map((t) => {
                  const on = watches[p.id] === t;
                  return (
                    <Press
                      key={t}
                      accessibilityState={{ selected: on }}
                      accessibilityLabel={`${naira(t)} or less`}
                      onPress={async () => {
                        tick();
                        watch(p.id, on ? null : t);
                        if (await account.signedIn()) await ask('watch_price', { p_product: p.id, p_below: on ? null : t }).catch(() => {});
                        if (on) return;
                        const ok = await allow();
                        say(ok ? `Watching for ${naira(t)} or less` : `Watching for ${naira(t)}. Turn on notifications to hear about it.`);
                      }}
                      style={[s.target, on ? { backgroundColor: color.blue, borderColor: color.blue } : null]}
                    >
                      {on && <Glyph name="check" size={16} c={color.paper} w={3} />}
                      <Price n={t} size={18} c={on ? color.paper : color.ink} />
                    </Press>
                  );
                })}
              </Row>
            </View>
            <View style={{ marginTop: 4 }}>
              {/* The opening mark hangs in the gutter, so every line starts on one edge. */}
              <View>
                <Txt v="title" style={s.hang}>“</Txt>
                <Txt v="title">No questions asked, no receipt or explanation needed.”</Txt>
              </View>
              <Txt c={color.inkSoft} style={{ marginTop: 6 }}>The Bokku return guarantee, at any store.</Txt>
            </View>
          </View>
        </View>
      </ScrollView>
      <View style={[s.dock, { paddingBottom: Math.max(bottom, 12) }]}>
        <View style={[s.page, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
          {qty > 0 && <Stepper qty={qty} name={p.short} onChange={(q) => setQty(p.id, q)} />}
          {qty > 0
            ? <Button tone="blue" style={{ flex: 1 }} label="See basket" onPress={() => go('/basket')} />
            : level === 'none' ? <Button style={{ flex: 1 }} tone={bellFor[p.id] ? 'quiet' : 'blue'} label={bellFor[p.id] ? 'We will tell you' : 'Tell me when it is back'} onPress={ring} />
            : <Button style={{ flex: 1 }} label="Add to basket" price={p.price} onPress={() => { done(); add(p.id); }} />}
        </View>
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  page: { width: '100%', maxWidth, alignSelf: 'center' },
  shadow: { width: 150, height: 14, borderRadius: 999, backgroundColor: 'rgba(27, 42, 128, 0.08)', marginTop: 4 },
  ticket: { backgroundColor: color.paper, marginHorizontal: gutter, marginTop: 6, padding: 20, borderRadius: radius.card, gap: 2 },
  better: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: color.paper, borderRadius: radius.chip + 2, padding: 12 },
  target: { flex: 1, minHeight: 50, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 5, backgroundColor: color.paper, borderWidth: 1, borderColor: color.line },
  hang: { position: 'absolute', left: -12 },
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: gutter, paddingTop: 10, backgroundColor: 'rgba(244, 246, 251, 0.95)' },
});
