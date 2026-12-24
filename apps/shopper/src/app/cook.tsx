import { useState } from 'react';
import { View } from 'react-native';

import { product } from '@bokku/shared/catalog';
import { done, tick } from '@bokku/shared/feel';
import { Button, Gap, Glyph, Press, Price, Row, Stepper, Txt } from '@bokku/shared/kit';
import { plural } from '@bokku/shared/money';
import { Pack } from '@bokku/shared/pack';
import { color } from '@bokku/shared/theme';
import { meals, shopFor } from '@/data/meals';
import { go } from '@/lib/go';
import { isLow } from '@/lib/refill';
import { useApp, useForecast } from '@/state/store';
import { Page } from '@/ui/page';

export default function Cook() {
  const addMany = useApp((s) => s.addMany);
  const stock = useApp((s) => s.stock);
  const [meal, setMeal] = useState(meals[0]);
  const [people, setPeople] = useState(6);
  const [flipped, setFlipped] = useState<Record<string, boolean>>({});
  const home = new Set(useForecast().filter((f) => !isLow(f)).map((f) => f.id));

  const list = shopFor(meal, people).map((l) => {
    const gone = stock[l.id] === 'none';
    return { ...l, gone, atHome: home.has(l.id), take: !gone && home.has(l.id) === !!flipped[l.id] };
  });
  const take = list.filter((l) => l.take);
  const cost = take.reduce((t, l) => t + product(l.id).price * l.qty, 0);

  return (
    <Page
      title="Cook for people"
      dock={
        <Button label={take.length ? `Add ${plural(take.length, 'item')}` : 'Nothing to buy'} price={take.length ? cost : undefined} disabled={!take.length}
          onPress={() => { done(); addMany(take.map(({ id, qty }) => ({ id, qty })), `${plural(take.length, 'item')} for ${meal.name.toLowerCase()} in your basket`); go('/basket'); }} />
      }
    >
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {meals.map((m) => {
          const on = m.id === meal.id;
          return (
            <Press key={m.id} accessibilityRole="radio" aria-checked={on} accessibilityState={{ checked: on }} onPress={() => { tick(); setMeal(m); setFlipped({}); }}
              style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 18, borderRadius: 999, backgroundColor: on ? color.blue : color.paper, borderWidth: 1, borderColor: on ? color.blue : color.line }}>
              <Txt v="strong" c={on ? color.paper : color.ink} numberOfLines={1}>{m.name}</Txt>
            </Press>
          );
        })}
      </View>
      <Gap h={22} />
      <Row style={{ justifyContent: 'space-between' }}>
        <Txt v="title">How many people</Txt>
        <Stepper qty={people} name="people" words={String(people)} onChange={(n) => setPeople(Math.min(100, Math.max(1, n)))} />
      </Row>
      <Gap h={16} />
      {list.map((l) => {
        const p = product(l.id);
        return (
          <Press key={l.id} dip={0.99} disabled={l.gone} accessibilityRole="checkbox" accessibilityState={{ checked: l.take }} aria-checked={l.take}
            onPress={() => { tick(); setFlipped((f) => ({ ...f, [l.id]: !f[l.id] })); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 72 }}>
            <Pack kind={p.kind} tone={p.tone} label={p.label} size={54} middle />
            <View style={{ flex: 1 }}>
              <Txt v="strong">{l.qty} {p.name}</Txt>
              <Txt v="small" c={color.inkSoft}>{l.gone ? 'Finished at your store today' : l.atHome ? 'You should still have this' : p.size}</Txt>
            </View>
            <Price n={p.price * l.qty} size={23} />
            <View style={{ width: 28, height: 28, borderRadius: 14, borderWidth: 2, borderColor: l.take ? color.blue : '#CBD0E2', backgroundColor: l.take ? color.blue : color.paper, alignItems: 'center', justifyContent: 'center' }}>
              {l.take && <Glyph name="check" c={color.paper} size={20} w={3} />}
            </View>
          </Press>
        );
      })}
      <Txt v="small" c={color.inkSoft} style={{ marginTop: 10 }}>Meat, fish and pepper are not counted. Amounts are a guide for a normal plate.</Txt>
    </Page>
  );
}
