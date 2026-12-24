import { router } from 'expo-router';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { FadeInDown, ZoomIn } from 'react-native-reanimated';

import { product, type Product } from '@bokku/shared/catalog';
import { tick } from '@bokku/shared/feel';
import { naira } from '@bokku/shared/money';
import { useApp } from '@/state/store';
import { Glyph, Press, Price, Txt } from '@bokku/shared/kit';
import { Pack } from '@bokku/shared/pack';
import { color, glow, gutter, radius, soft } from '@bokku/shared/theme';

const GAP = 8;
export const maxWidth = 560;
export const usePage = () => Math.min(useWindowDimensions().width, maxWidth);

function Item({ p, width, ticket, note }: { p: Product; width: number; ticket: string; note?: string }) {
  const qty = useApp((s) => s.basket[p.id] ?? 0);
  const add = useApp((s) => s.add);
  const level = useApp((s) => s.stock[p.id] ?? 'plenty');
  const gone = level === 'none';
  // Redraws this ticket when its price drops.
  useApp((s) => s.prices[p.id]);
  return (
    <View style={{ width }}>
      <Press
        accessibilityLabel={`${p.name}, ${p.size}, ${naira(p.price)}`}
        accessibilityHint="Opens details"
        onPress={() => router.push(`/product/${p.id}`)}
      >
        <View style={[s.card, { backgroundColor: ticket }, ticket === color.paper && soft]}>
          <View style={[s.stage, { height: width * 0.8 }]}>
            <View style={gone ? { opacity: 0.3 } : null} needsOffscreenAlphaCompositing={gone}>
              <Pack kind={p.kind} tone={p.tone} label={p.label} size={width * 0.66 * (p.scale ?? 1)} />
            </View>
            {level === 'few' && !gone && <View style={s.few}><Txt v="ticket" style={{ fontSize: 11, lineHeight: 14 }}>Few left</Txt></View>}
          </View>
          <View style={{ paddingHorizontal: 4, paddingTop: 8 }}>
            <Price n={p.price} size={19} />
            <Txt v="ticket" numberOfLines={1} style={{ marginTop: 3 }}>{note ?? p.name}</Txt>
            <View style={s.size}><Txt v="ticket" c={color.inkSoft} numberOfLines={1}>{gone ? 'Finished today' : p.size}</Txt></View>
          </View>
        </View>
      </Press>
      <Press
        accessibilityLabel={gone ? `Tell me when ${p.short} is back` : qty ? `Add another ${p.short}, ${qty} in basket` : `Add ${p.short} to basket`}
        dip={0.86}
        hitSlop={8}
        onPress={() => { tick(); if (gone) router.push(`/product/${p.id}`); else add(p.id); }}
        style={[s.add, { backgroundColor: qty ? color.ink : color.blue }, !qty && glow]}
      >
        {gone ? <Glyph name="bell" c={color.paper} size={20} /> : qty ? (
          <Animated.View key={qty} entering={ZoomIn.duration(160)}>
            <Txt v="strong" c={color.yellow} style={{ fontVariant: ['tabular-nums'] }}>{qty}</Txt>
          </Animated.View>
        ) : <Glyph name="plus" c={color.paper} size={20} w={3} />}
      </Press>
    </View>
  );
}

/** Three across, like a real bay. Aisles run down the page, so nothing scrolls sideways. */
export function Shelf({ ids, ticket = color.paper, notes }: { ids: string[]; ticket?: string; notes?: Record<string, string> }) {
  const page = usePage();
  const w = Math.floor((page - gutter * 2 - GAP * 2) / 3);
  const rows: string[][] = [];
  for (let i = 0; i < ids.length; i += 3) rows.push(ids.slice(i, i + 3));
  return (
    <View style={{ gap: GAP + 4 }}>
      {rows.map((row, r) => (
        <View key={row.join()} style={{ flexDirection: 'row', gap: GAP, paddingHorizontal: gutter }}>
          {row.map((id, i) => (
            <Animated.View key={id} entering={FadeInDown.delay(Math.min(r * 3 + i, 9) * 40).duration(380).springify().damping(20)}>
              <Item p={product(id)} width={w} ticket={ticket} note={notes?.[id]} />
            </Animated.View>
          ))}
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  card: { borderRadius: radius.chip + 2, padding: 6, paddingBottom: 8 },
  stage: { borderRadius: radius.chip - 2, backgroundColor: '#F1F4FD', alignItems: 'center', justifyContent: 'center' },
  few: { position: 'absolute', left: 6, top: 6, backgroundColor: color.yellow, borderRadius: radius.pill, paddingHorizontal: 7, paddingVertical: 2 },
  size: { height: 20, justifyContent: 'center' },
  add: { position: 'absolute', right: 11, top: 11, width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center' },
});
