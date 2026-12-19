import { router } from 'expo-router';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import Animated, { ZoomIn } from 'react-native-reanimated';

import { product, type Product } from '@bokku/shared/catalog';
import { tick } from '@bokku/shared/feel';
import { naira } from '@bokku/shared/money';
import { useApp } from '@/state/store';
import { Glyph, Press, Price, Txt } from '@bokku/shared/kit';
import { Pack } from '@bokku/shared/pack';
import { color, gutter } from '@bokku/shared/theme';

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
        <View style={{ height: width * 0.98, alignItems: 'center', justifyContent: 'flex-end' }}>
          <View style={gone ? { opacity: 0.3 } : null} needsOffscreenAlphaCompositing={gone}>
            <Pack kind={p.kind} tone={p.tone} label={p.label} size={width * 0.9 * (p.scale ?? 1)} />
          </View>
        </View>
        <View style={s.rail} />
        <View style={[s.ticket, { backgroundColor: ticket }]}>
          <Price n={p.price} size={29} />
          <Txt v="ticket" numberOfLines={1} style={{ marginTop: 2, marginRight: -6 }}>{note ?? p.name}</Txt>
          <View style={s.size}><Txt v="ticket" c={color.inkSoft} numberOfLines={2}>{gone ? 'Finished today' : level === 'few' ? 'Few left' : p.size}</Txt></View>
        </View>
      </Press>
      <Press
        accessibilityLabel={gone ? `Tell me when ${p.short} is back` : qty ? `Add another ${p.short}, ${qty} in basket` : `Add ${p.short} to basket`}
        dip={0.86}
        hitSlop={8}
        onPress={() => { tick(); if (gone) router.push(`/product/${p.id}`); else add(p.id); }}
        style={[s.add, { backgroundColor: qty ? color.ink : color.blue }]}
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
export function Shelf({ ids, ticket = color.yellow, notes }: { ids: string[]; ticket?: string; notes?: Record<string, string> }) {
  const page = usePage();
  const w = Math.floor((page - gutter * 2 - GAP * 2) / 3);
  const rows: string[][] = [];
  for (let i = 0; i < ids.length; i += 3) rows.push(ids.slice(i, i + 3));
  return (
    <View style={{ gap: 22 }}>
      {rows.map((row) => (
        <View key={row.join()}>
          <View style={[s.beam, { top: w * 0.98 }]} />
          <View style={{ flexDirection: 'row', gap: GAP, paddingHorizontal: gutter }}>
            {row.map((id) => <Item key={id} p={product(id)} width={w} ticket={ticket} note={notes?.[id]} />)}
          </View>
        </View>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  beam: { position: 'absolute', left: 0, right: 0, height: 12, backgroundColor: color.blue, borderBottomWidth: 4, borderBottomColor: color.blueDeep },
  rail: { height: 8 },
  ticket: { paddingHorizontal: 8, paddingTop: 7, paddingBottom: 4, borderBottomLeftRadius: 3, borderBottomRightRadius: 3, borderTopLeftRadius: 3, borderTopRightRadius: 3 },
  size: { height: 40, justifyContent: 'center', paddingRight: 38 },
  add: { position: 'absolute', right: 6, bottom: 6, width: 36, height: 36, borderRadius: 18, alignItems: 'center', justifyContent: 'center' },
});
