import { StyleSheet, View } from 'react-native';

import { Glyph, Rise, Row, Txt } from '@bokku/shared/kit';
import { digits, naira } from '@bokku/shared/money';
import type { Move } from '@bokku/shared/rewards';
import { color, radius, soft } from '@bokku/shared/theme';

export function when(at: number) {
  return new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export function History({ list, money }: { list: Move[]; money: boolean }) {
  if (!list.length) return <Txt c={color.inkSoft}>Nothing yet.</Txt>;
  return (
    <View style={[s.card, soft]}>
      {list.slice(0, 20).map((m, i) => (
        <Rise key={`${m.at}.${i}`} i={i}>
        <Row style={[s.line, i > 0 && s.rule]}>
          <View style={[s.dot, { backgroundColor: m.amount > 0 ? color.blueSoft : color.wall }]}>
            <Glyph name={m.amount > 0 ? 'plus' : 'minus'} size={16} c={m.amount > 0 ? color.blue : color.inkSoft} />
          </View>
          <View style={{ flex: 1 }}>
            <Txt v="strong" numberOfLines={1}>{m.note}</Txt>
            <Txt v="small" c={color.inkSoft}>{when(m.at)}</Txt>
          </View>
          <Txt v="head" c={m.amount > 0 ? color.blue : color.ink}>
            {m.amount > 0 ? '+' : '−'}{money ? naira(Math.abs(m.amount)) : digits(Math.abs(m.amount))}
          </Txt>
        </Row>
        </Rise>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: color.paper, borderRadius: radius.card, paddingHorizontal: 16 },
  line: { minHeight: 64, gap: 12 },
  rule: { borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: color.line },
  dot: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
});
