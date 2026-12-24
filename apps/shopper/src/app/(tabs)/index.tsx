import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedRef } from 'react-native-reanimated';

import { aisles, product, products } from '@bokku/shared/catalog';
import { openWords, store } from '@bokku/shared/stores';
import { done, tick } from '@bokku/shared/feel';
import { listWords, plural } from '@bokku/shared/money';
import { isLow, shortLeft } from '@/lib/refill';
import { useRewards } from '@/lib/rewards';
import { digits, naira } from '@bokku/shared/money';
import { useApp, useForecast, useUi } from '@/state/store';
import { Button, Glyph, Press, Price, Rise, Row, Txt } from '@bokku/shared/kit';
import { Pack } from '@bokku/shared/pack';
import { Screen } from '@/ui/screen';
import { Shelf } from '@/ui/shelf';
import { color, gutter, radius, soft } from '@bokku/shared/theme';

export default function Shop() {
  const list = useAnimatedRef<Animated.ScrollView>();
  const spots = useRef<Record<string, number>>({});
  const body = useRef(0);
  const [here, setHere] = useState('');
  const { jump, open } = useUi();
  const storeId = useApp((s) => s.storeId);
  const addMany = useApp((s) => s.addMany);
  const basket = useApp((s) => s.basket);
  const low = useForecast().filter(isLow);
  const waiting = low.filter((f) => !basket[f.id]);
  const shop = store(storeId);
  const r = useRewards();
  const name = useApp((x) => x.name);
  const unread = useApp((x) => x.inbox.filter((m) => !m.read).length);
  const hour = new Date().getHours();
  const hello = `${hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'}${name.trim() ? `, ${name.trim().split(/\s+/)[0]}` : ''}`;

  const goTo = (id: string) => {
    const y = spots.current[id];
    if (y !== undefined) list.current?.scrollTo({ y: body.current + y - 60, animated: true });
  };
  useEffect(() => { if (jump) setTimeout(() => goTo(jump.aisle), 60); }, [jump?.key]);

  const onY = (y: number) => {
    const at = y - body.current + 70;
    let name = '';
    for (const a of aisles) if ((spots.current[a.id] ?? Infinity) <= at) name = a.name;
    setHere(name);
  };

  const names = low.map((f) => product(f.id).short);
  const said = names.length > 3 ? `${names.length} things at home` : listWords(names);
  const headline = low.length
    ? `${said[0].toUpperCase()}${said.slice(1)} ${names.length === 1 ? 'is' : 'are'} nearly finished`
    : 'Nothing at home is running low';

  return (
    <Screen
      title={here || shop.name}
      scrollRef={list}
      onY={onY}
      onBody={(y) => { body.current = y; }}
      top={
        <View>
          <Row style={s.store}>
            <Press accessibilityLabel={`${shop.name}, ${openWords(new Date())}. Change store`} dip={0.97} onPress={() => { tick(); open({ panel: true }); }} style={s.where}>
              <View style={s.open} />
              <View style={{ flexShrink: 1 }}>
                <Txt v="strong" numberOfLines={1}>{shop.name}</Txt>
                <Txt v="small" c={color.inkSoft} numberOfLines={1}>{openWords(new Date())}</Txt>
              </View>
              <Glyph name="down" size={18} c={color.inkSoft} />
            </Press>
            <View style={{ flex: 1 }} />
            <Press accessibilityLabel={unread ? `Messages, ${unread} new` : 'Messages'} dip={0.9} onPress={() => { tick(); router.push('/messages'); }} style={[s.menu, soft]}>
              <Glyph name="bell" size={20} />
              {unread > 0 && <View style={s.unread} />}
            </Press>
            <Press accessibilityLabel="Menu, account and stores" dip={0.9} onPress={() => { tick(); open({ panel: true }); }} style={[s.menu, { backgroundColor: color.ink }]}>
              <Txt v="strong" c={color.paper}>{(name.trim()[0] ?? 'B').toUpperCase()}</Txt>
            </Press>
          </Row>
          <Rise><Txt v="small" c={color.inkSoft} style={{ paddingHorizontal: gutter, marginTop: 20 }}>{hello}</Txt></Rise>
          <Rise><Txt v="display" accessibilityRole="header" style={s.headline}>{headline}</Txt></Rise>
          {low.length > 0 ? (
            <>
              <Shelf
                ids={low.slice(0, 3).map((f) => f.id)}
                ticket={color.paper}
                notes={Object.fromEntries(low.map((f) => [f.id, shortLeft(f.daysLeft)]))}
              />
              <Button
                tone="blue"
                style={{ marginHorizontal: gutter, marginTop: 20 }}
                label={waiting.length ? `Refill ${waiting.length === 1 ? product(waiting[0].id).short : `all ${waiting.length}`}` : 'All in your basket'}
                disabled={!waiting.length}
                price={waiting.length ? waiting.reduce((t, f) => t + product(f.id).price * f.usualQty, 0) : undefined}
                onPress={() => {
                  done();
                  addMany(waiting.map((f) => ({ id: f.id, qty: f.usualQty })), `${plural(waiting.length, 'item')} in your basket`);
                }}
              />
            </>
          ) : (
            <Txt c={color.inkSoft} style={{ paddingHorizontal: gutter }}>Shop as usual. We learn how long things last in your house and remind you before they finish.</Txt>
          )}
        </View>
      }
    >
      <View>
        <Rise i={1}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.index}>
            {aisles.map((a) => (
              <Press key={a.id} dip={0.95} accessibilityLabel={`Go to ${a.name}`} onPress={() => { tick(); goTo(a.id); }} style={s.link}>
                <Txt v="strong" numberOfLines={1}>{a.name}</Txt>
              </Press>
            ))}
          </ScrollView>
        </Rise>
        <Rise i={2}>
          <Row style={s.money}>
            <Press dip={0.97} accessibilityLabel={r ? `Wallet, ${naira(r.balance)}` : 'Wallet'} onPress={() => { tick(); router.push('/wallet'); }} style={[s.half, soft]}>
              <Txt v="small" c={color.inkSoft}>Wallet</Txt>
              {r ? <Price n={r.balance} size={20} roll /> : <Txt v="head">Sign in</Txt>}
            </Press>
            <Press dip={0.97} accessibilityLabel={r ? `${r.points} points. ${r.playedToday ? '' : 'Today’s game is ready'}` : 'Rewards'} onPress={() => { tick(); router.push('/rewards'); }} style={[s.half, soft]}>
              <Row style={{ gap: 6 }}>
                {!!r && !r.playedToday && <View style={s.ready} />}
                <Txt v="small" c={color.inkSoft}>{r && !r.playedToday ? 'Game ready' : 'Points'}</Txt>
              </Row>
              <Txt v="title" numberOfLines={1}>{r ? digits(r.points) : 'Rewards'}</Txt>
            </Press>
          </Row>
        </Rise>
        <Rise i={3}>
          <Press dip={0.98} accessibilityLabel="Cook for people. Pick a meal and we fill the basket" onPress={() => { tick(); router.push('/cook'); }} style={s.cook}>
            <View style={{ flex: 1, gap: 4, paddingBottom: 20 }}>
              <Txt v="small" c={color.yellow}>Meal planner</Txt>
              <Txt v="title" c={color.paper}>Cooking for people?</Txt>
              <Txt v="small" c="#B8BEDA">Pick a meal. We count the packs.</Txt>
            </View>
            {['rice5', 'oil1'].map((id) => { const p = product(id); return <Pack key={id} kind={p.kind} tone={p.tone} label={p.label} size={58} />; })}
          </Press>
        </Rise>
        {aisles.map((a) => (
          <View key={a.id} onLayout={(e) => { spots.current[a.id] = e.nativeEvent.layout.y; }} style={s.aisle}>
            <Row style={{ paddingHorizontal: gutter, marginBottom: 12 }}>
              <Txt v="title" accessibilityRole="header">{a.name}</Txt>
            </Row>
            <Shelf ids={products.filter((p) => p.aisle === a.id).map((p) => p.id)} />
          </View>
        ))}
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  store: { gap: 8, paddingHorizontal: gutter, minHeight: 48 },
  where: { flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1, paddingVertical: 4 },
  menu: { width: 44, height: 44, borderRadius: 22, backgroundColor: color.paper, alignItems: 'center', justifyContent: 'center' },
  unread: { position: 'absolute', right: 11, top: 10, width: 9, height: 9, borderRadius: 5, backgroundColor: color.red, borderWidth: 2, borderColor: color.paper },
  open: { width: 7, height: 7, borderRadius: 4, backgroundColor: '#2FBF71' },
  headline: { paddingHorizontal: gutter, marginTop: 4, marginBottom: 18 },
  index: { flexDirection: 'row', gap: 8, paddingHorizontal: gutter, paddingTop: 22, paddingBottom: 20 },
  link: { minHeight: 40, justifyContent: 'center', paddingHorizontal: 16, borderRadius: radius.pill, backgroundColor: color.paper, borderWidth: 1, borderColor: color.line },
  cook: { backgroundColor: color.ink, marginHorizontal: gutter, borderRadius: radius.card, paddingLeft: 20, paddingRight: 10, paddingTop: 20, flexDirection: 'row', alignItems: 'flex-end', minHeight: 116, overflow: 'hidden' },
  aisle: { paddingTop: 30, paddingBottom: 4 },
  money: { gap: 10, paddingHorizontal: gutter, paddingBottom: 14 },
  half: { flex: 1, backgroundColor: color.paper, borderRadius: radius.chip + 2, paddingHorizontal: 16, paddingVertical: 14, minHeight: 72, justifyContent: 'center', gap: 4 },
  ready: { width: 7, height: 7, borderRadius: 4, backgroundColor: color.yellow },
});
