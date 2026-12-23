import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedRef } from 'react-native-reanimated';

import { aisles, product, products } from '@bokku/shared/catalog';
import { openWords, store } from '@bokku/shared/stores';
import { done, tick } from '@bokku/shared/feel';
import { listWords, plural } from '@bokku/shared/money';
import { isLow, shortLeft } from '@/lib/refill';
import { useRewards } from '@/lib/rewards';
import { digits, naira } from '@bokku/shared/money';
import { useApp, useForecast, useUi } from '@/state/store';
import { Button, Glyph, Press, Row, Txt } from '@bokku/shared/kit';
import { Pack } from '@bokku/shared/pack';
import { Screen } from '@/ui/screen';
import { Shelf } from '@/ui/shelf';
import { color, gutter } from '@bokku/shared/theme';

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
          <Press accessibilityLabel={`${shop.name}, ${openWords(new Date())}. Change store`} dip={0.98} onPress={() => { tick(); open({ panel: true }); }} style={s.store}>
            <Glyph name="menu" size={26} />
            <View style={{ flex: 1 }}>
              <Txt v="strong" numberOfLines={1}>{shop.name}</Txt>
              <Txt v="small" numberOfLines={1}>{openWords(new Date())}</Txt>
            </View>
          </Press>
          <Txt v="display" accessibilityRole="header" style={s.headline}>{headline}</Txt>
          {low.length > 0 ? (
            <>
              <Shelf
                ids={low.slice(0, 3).map((f) => f.id)}
                ticket={color.paper}
                notes={Object.fromEntries(low.map((f) => [f.id, shortLeft(f.daysLeft)]))}
              />
              <Button
                tone="ink"
                style={{ marginHorizontal: gutter, marginTop: 22 }}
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
            <Txt style={{ paddingHorizontal: gutter }}>Shop as usual. We learn how long things last in your house and remind you before they finish.</Txt>
          )}
        </View>
      }
    >
      <View>
        <View style={s.index}>
          {aisles.map((a) => (
            <Press key={a.id} dip={0.98} accessibilityLabel={`Go to ${a.name}`} onPress={() => { tick(); goTo(a.id); }} style={s.link}>
              <Txt v="head" numberOfLines={1}>{a.name}</Txt>
            </Press>
          ))}
        </View>
        <Row style={s.money}>
          <Press dip={0.98} accessibilityLabel={r ? `Wallet, ${naira(r.balance)}` : 'Wallet'} onPress={() => { tick(); router.push('/wallet'); }} style={s.half}>
            <Txt v="small" c={color.inkSoft}>Wallet</Txt>
            <Txt v="head" numberOfLines={1}>{r ? naira(r.balance) : 'Sign in'}</Txt>
          </Press>
          <Press dip={0.98} accessibilityLabel={r ? `${r.points} points. ${r.playedToday ? '' : 'Today’s game is ready'}` : 'Rewards'} onPress={() => { tick(); router.push('/rewards'); }} style={s.half}>
            <Txt v="small" c={color.inkSoft}>{r && !r.playedToday ? 'Game ready' : 'Points'}</Txt>
            <Row style={{ gap: 8 }}>
              <Txt v="head" numberOfLines={1}>{r ? digits(r.points) : 'Rewards'}</Txt>
              {!!r && !r.playedToday && <View style={s.ready} />}
            </Row>
          </Press>
        </Row>
        <Press dip={0.99} accessibilityLabel="Cook for people. Pick a meal and we fill the basket" onPress={() => { tick(); router.push('/cook'); }} style={s.cook}>
          <View style={{ flex: 1, gap: 4, paddingBottom: 20 }}>
            <Txt v="title" c={color.paper}>Cooking for people?</Txt>
            <Txt c={color.paper}>Pick a meal. We count the packs.</Txt>
          </View>
          {['rice5', 'oil1'].map((id) => { const p = product(id); return <Pack key={id} kind={p.kind} tone={p.tone} label={p.label} size={62} />; })}
        </Press>
        {aisles.map((a) => (
          <View key={a.id} onLayout={(e) => { spots.current[a.id] = e.nativeEvent.layout.y; }} style={s.aisle}>
            <Row style={{ paddingHorizontal: gutter, marginBottom: 4 }}>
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
  store: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: gutter, minHeight: 48 },
  headline: { paddingHorizontal: gutter, marginTop: 18, marginBottom: 14 },
  index: { flexDirection: 'row', flexWrap: 'wrap', paddingHorizontal: gutter, paddingVertical: 18 },
  link: { width: '50%', minHeight: 46, justifyContent: 'center', paddingRight: 8 },
  cook: { backgroundColor: color.blue, paddingLeft: gutter, paddingRight: 8, paddingTop: 20, flexDirection: 'row', alignItems: 'flex-end', paddingBottom: 0, minHeight: 104 },
  aisle: { paddingTop: 26, paddingBottom: 30 },
  money: { gap: 10, paddingHorizontal: gutter, paddingBottom: 18 },
  half: { flex: 1, backgroundColor: color.wall, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 12, minHeight: 64, justifyContent: 'center' },
  ready: { width: 10, height: 10, borderRadius: 5, backgroundColor: color.blue },
});
