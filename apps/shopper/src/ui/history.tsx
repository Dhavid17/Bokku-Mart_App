import { StyleSheet, View } from 'react-native';

import { Row, Txt } from '@bokku/shared/kit';
import { digits, naira } from '@bokku/shared/money';
import type { Move } from '@bokku/shared/rewards';
import { color } from '@bokku/shared/theme';

export function when(at: number) {
  return new Date(at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export function History({ list, money }: { list: Move[]; money: boolean }) {
  if (!list.length) return <Txt c={color.inkSoft}>Nothing yet.</Txt>;
  return (
    <View>
      {list.slice(0, 20).map((m, i) => (
        <Row key={`${m.at}.${i}`} style={s.line}>
          <View style={{ flex: 1 }}>
            <Txt v="strong" numberOfLines={1}>{m.note}</Txt>
            <Txt v="small" c={color.inkSoft}>{when(m.at)}</Txt>
          </View>
          <Txt v="head" c={m.amount > 0 ? color.blue : color.ink}>
            {m.amount > 0 ? '+' : '−'}{money ? naira(Math.abs(m.amount)) : digits(Math.abs(m.amount))}
          </Txt>
        </Row>
      ))}
    </View>
  );
}

const s = StyleSheet.create({
  line: { minHeight: 56, gap: 12, borderBottomWidth: StyleSheet.hairlineWidth * 2, borderBottomColor: color.line },
});
