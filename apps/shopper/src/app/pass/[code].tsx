import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Linking, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { product } from '@bokku/shared/catalog';
import { store } from '@bokku/shared/stores';
import { naira, plural } from '@bokku/shared/money';
import { useApp } from '@/state/store';
import { Button, Gap, IconButton, Press, Price, Pulse, Rise, Row, Txt } from '@bokku/shared/kit';
import { Aura } from '@bokku/shared/aura';
import { ask, live as onServer } from '@bokku/shared/server';
import { PASS_LASTS, writePass } from '@bokku/shared/pass';
import { go } from '@/lib/go';
import { loadOrders } from '@/lib/sync';
import { Qr } from '@bokku/shared/qr';
import { maxWidth, usePage } from '@/ui/shelf';
import { color, gutter, lift, radius, soft } from '@bokku/shared/theme';

const reasons = ['spoilt', 'damaged', 'wrong item', 'not happy'] as const;

export default function Pass() {
  const { code } = useLocalSearchParams<{ code: string }>();
  const { top, bottom } = useSafeAreaInsets();
  const page = usePage();
  const order = useApp((s) => s.orders.find((o) => o.code === code || o.id === code));
  const addMany = useApp((s) => s.addMany);
  const { returns, giveBack, say, practice } = useApp();
  const [picking, setPicking] = useState<string | null>(null);
  useEffect(() => {
    if (!onServer) return;
    void loadOrders();
    const t = setInterval(loadOrders, 12_000);
    return () => clearInterval(t);
  }, []);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 10_000); return () => clearInterval(t); }, []);

  const home = () => (router.canGoBack() ? router.back() : router.replace('/'));
  if (!order) {
    return (
      <View style={{ flex: 1, justifyContent: 'center', padding: gutter, gap: 16 }}>
        <Txt v="display">No trip with that code</Txt>
        <Button label="Back to the shop" onPress={() => router.replace('/')} />
      </View>
    );
  }

  const n = order.lines.reduce((t, l) => t + l.qty, 0);
  const left = Math.ceil((order.at + PASS_LASTS - now) / 60_000);
  const collect = order.mode === 'collect';
  const live = order.status ? ['paid', 'packing', 'ready'].includes(order.status) && (collect || left > 0) : collect ? now - order.at < 86_400_000 : left > 0;
  const ready = order.status ? order.status === 'ready' : now - order.at > 180_000;
  const canReturn = !live && now - order.at < 30 * 86_400_000;
  const sendBack = async (id: string, reason: string) => {
    setPicking(null);
    try {
      if (onServer) await ask('ask_return', { p_order: order.id, p_product: id, p_qty: 1, p_reason: reason });
      giveBack({ code: order.code, id, qty: 1, reason });
      say(`Bring the ${product(id).short} to any store for your money back`);
    } catch (e) { say(e instanceof Error ? e.message : 'That did not go through. Try again.'); }
  };
  const qr = order.token ?? writePass({ code: order.code, storeId: order.storeId, mode: order.mode, at: order.at, lines: order.lines });
  // Pitch mode: with one phone you cannot scan your own screen, so this hands the pass to the staff app.
  const toStaff = () => Linking.openURL(`bokkustaff://scan?p=${encodeURIComponent(qr)}`).catch(() => say('Install the Bokku Staff app on this phone first'));
  const title = !live
    ? new Date(order.at).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' })
    : collect ? (ready ? 'Ready. Come and collect' : 'Your shopping is being packed') : 'Paid. Show this at the door';

  return (
    <View style={{ flex: 1, backgroundColor: color.wall }}>
      <Aura name="pass" />
      <ScrollView contentContainerStyle={{ paddingTop: top + 8, paddingBottom: Math.max(bottom, 12) + 20 }}>
        <View style={[s.page, { paddingHorizontal: gutter }]}>
          <IconButton name="close" label="Close" bg={color.paper} onPress={home} style={[{ alignSelf: 'flex-end' }, soft]} />
          <Gap h={6} />
          <Rise><Txt v="display" accessibilityRole="header">{title}</Txt></Rise>
          <Row style={{ gap: 8, marginTop: 8 }}>
          {live && <Pulse />}
          <Txt v="strong" c={color.inkSoft} style={{ flex: 1 }}>
            {live ? (collect ? `Bring this code to ${store(order.storeId).name}` : `Works for ${plural(left, 'more minute', 'more minutes')} at ${store(order.storeId).name}`) : `Bought at ${store(order.storeId).name}`}
          </Txt>
          </Row>
          {live && (
            <Rise i={1} style={[s.code, lift]}>
              <Qr value={qr} size={Math.min(page - gutter * 2 - 60, 270)} />
              <Txt v="display" style={{ letterSpacing: 5, marginTop: 2 }} accessibilityLabel={order.code.split('').join(' ')}>{order.code}</Txt>
              {(!order.status || practice) && <Txt v="small" c={color.inkSoft}>Demo pass, nothing was charged</Txt>}
            </Rise>
          )}
          {live && !onServer && Platform.OS !== 'web' && (
            <>
              <Gap h={14} />
              <Button label={collect ? 'Send to the staff app' : 'Show it in the staff app'} onPress={toStaff} />
            </>
          )}
          <Gap h={22} />
          <Row style={{ justifyContent: 'space-between' }}>
            <Txt v="title">{plural(n, 'item')}</Txt>
            <Price n={order.total} size={34} />
          </Row>
          <Gap h={8} />
          <View style={[s.list, soft]}>
          {order.lines.map((l) => {
            const sent = returns.some((r) => r.code === order.code && r.id === l.id);
            return (
            <View key={l.id}>
            <Row style={{ minHeight: 34, gap: 6 }}>
              <Txt v="strong" style={{ width: 22, fontVariant: ['tabular-nums'] }}>{l.qty}</Txt>
              <Txt style={{ flex: 1 }} numberOfLines={1}>{product(l.id).name}, {product(l.id).size}</Txt>
              <Txt v="strong" style={{ fontVariant: ['tabular-nums'] }}>{naira(product(l.id).price * l.qty)}</Txt>
            </Row>
            {sent && <Txt v="small" style={{ marginLeft: 28 }}>Returning. Take it to any store.</Txt>}
            {canReturn && !sent && (
              <Press dip={0.99} hitSlop={4} accessibilityLabel={`Return ${product(l.id).name}`} onPress={() => setPicking(picking === l.id ? null : l.id)} style={{ marginLeft: 28, minHeight: 36, justifyContent: 'center', alignSelf: 'flex-start' }}>
                <Txt v="small" style={{ textDecorationLine: 'underline' }}>Return this</Txt>
              </Press>
            )}
            {picking === l.id && (
              <View style={{ marginLeft: 28, flexDirection: 'row', flexWrap: 'wrap', gap: 8, paddingBottom: 12 }}>
                {reasons.map((r) => (
                  <Press key={r} onPress={() => sendBack(l.id, r)} style={s.reason}><Txt v="strong">{r[0].toUpperCase() + r.slice(1)}</Txt></Press>
                ))}
              </View>
            )}
            </View>
            );
          })}
          </View>
          <Gap h={22} />
          {live
            ? <Button label="Done" onPress={() => go('/')} />
            : <Button label="Buy all of this again" onPress={() => { addMany(order.lines, `${plural(n, 'item')} in your basket`); go('/basket'); }} />}
        </View>
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  reason: { backgroundColor: color.blueSoft, borderRadius: radius.pill, paddingHorizontal: 16, minHeight: 40, justifyContent: 'center' },
  page: { width: '100%', maxWidth, alignSelf: 'center' },
  code: { backgroundColor: color.paper, borderRadius: 28, alignItems: 'center', paddingTop: 22, paddingBottom: 22, marginTop: 22 },
  list: { backgroundColor: color.paper, borderRadius: radius.card, paddingHorizontal: 16, paddingVertical: 10 },
});
