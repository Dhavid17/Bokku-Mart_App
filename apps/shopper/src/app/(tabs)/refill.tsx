import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { FadeIn, LinearTransition } from 'react-native-reanimated';

import { product } from '@bokku/shared/catalog';
import { done, tick } from '@bokku/shared/feel';
import { naira } from '@bokku/shared/money';
import { allow } from '@/lib/notices';
import { isLow, leftWords } from '@/lib/refill';
import { useApp, useForecast } from '@/state/store';
import { Gap, IconButton, Press, Row, Rule, Stepper, Toggle, Txt } from '@bokku/shared/kit';
import { Pack } from '@bokku/shared/pack';
import { Screen } from '@/ui/screen';
import { color, gutter } from '@bokku/shared/theme';

export default function Refill() {
  const list = useForecast();
  const { basket, add, setRule, rules, settings, set, say, wants, want } = useApp();
  const [openId, setOpen] = useState<string | null>(null);
  const month = list.reduce((t, f) => t + (product(f.id).price * f.usualQty * 30) / f.everyDays, 0);
  const stopped = Object.entries(rules).filter(([, r]) => r.off).map(([id]) => id);

  const remind = async (v: boolean) => {
    if (v && !(await allow())) {
      say('Notifications are off for this app. Turn them on in your phone settings.');
      return;
    }
    want({ refills: v });
  };

  return (
    <Screen
      title="Refill"
      top={
        <View style={{ paddingHorizontal: gutter }}>
          <Gap h={10} />
          <Txt v="display" accessibilityRole="header">What finishes next</Txt>
          <Txt style={{ marginTop: 8 }}>
            {list.length
              ? `Worked out from your past trips. Keeping these stocked costs about ${naira(Math.round(month / 100) * 100)} a month.`
              : 'Buy the same thing twice and it shows up here with the day it should finish.'}
          </Txt>
        </View>
      }
    >
      <View style={{ paddingHorizontal: gutter, paddingTop: 14 }}>
        {list.map((f) => {
          const p = product(f.id);
          const low = isLow(f);
          const open = openId === f.id;
          const inBasket = basket[f.id] ?? 0;
          return (
            <Animated.View key={f.id} layout={LinearTransition.duration(180)} style={[s.item, low && s.low]}>
              <Row style={{ gap: 12 }}>
                <Press
                  dip={0.99}
                  accessibilityLabel={`${p.name}, ${leftWords(f.daysLeft)}`}
                  accessibilityHint="Change how often you buy it"
                  accessibilityState={{ expanded: open }}
                  onPress={() => { tick(); setOpen(open ? null : f.id); }}
                  style={s.main}
                >
                  <Pack kind={p.kind} tone={p.tone} label={p.label} size={58} middle />
                  <View style={{ flex: 1 }}>
                    <Txt v="strong" numberOfLines={1}>{p.name}</Txt>
                    <Txt v="small" c={low ? color.ink : color.inkSoft}>{leftWords(f.daysLeft)}</Txt>
                    <View style={s.level}>
                      <View style={[s.fill, { width: `${Math.max(3, f.share * 100)}%` }]} />
                    </View>
                  </View>
                </Press>
                <IconButton
                  name={inBasket ? 'check' : 'plus'}
                  label={inBasket ? `${p.short} is in your basket` : `Add ${f.usualQty} ${p.short}`}
                  bg={inBasket ? color.ink : color.blue}
                  c={inBasket ? color.yellow : color.paper}
                  disabled={!!inBasket}
                  onPress={() => { done(); add(f.id, f.usualQty); }}
                />
              </Row>
              {open && (
                <Animated.View entering={FadeIn.duration(160)} style={s.more}>
                  <Txt v="small">You usually buy {f.usualQty} every</Txt>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Stepper qty={f.everyDays} name="days" words={f.everyDays === 1 ? '1 day' : `${f.everyDays} days`} onChange={(n) => setRule(f.id, { everyDays: Math.min(90, Math.max(1, n)) })} />
                    <Press hitSlop={8} onPress={() => { setRule(f.id, { off: true }); say(`${p.name} will not be tracked`, () => setRule(f.id, { off: false })); }} style={{ paddingVertical: 10 }}>
                      <Txt v="strong" c={color.blueDeep}>Stop tracking</Txt>
                    </Press>
                  </Row>
                </Animated.View>
              )}
            </Animated.View>
          );
        })}
        {stopped.length > 0 && (
          <Press onPress={() => stopped.forEach((id) => setRule(id, { off: false }))} style={{ paddingVertical: 14 }}>
            <Txt v="strong" c={color.blueDeep}>Track {stopped.length === 1 ? product(stopped[0]).short : `${stopped.length} stopped items`} again</Txt>
          </Press>
        )}
        <Gap h={26} />
        <Txt v="title" accessibilityRole="header">Do it for me</Txt>
        <Gap h={4} />
        <Toggle title="Fill my basket when things run low" note="You still check and pay. Nothing is bought without you." on={settings.autoAdd} onChange={(v) => set({ autoAdd: v })} />
        <Rule />
        <Toggle title="Remind me the evening before" note="One message at 6pm, only when something is about to finish." on={wants.refills} onChange={remind} />
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  item: { paddingVertical: 10 },
  // The highlight sticks out past the gutter so the packs stay in line with the rest.
  low: { backgroundColor: color.yellowSoft, marginHorizontal: -12, paddingHorizontal: 12, borderRadius: 12, marginBottom: 6 },
  main: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14 },
  level: { height: 8, borderRadius: 4, backgroundColor: '#D3DAF6', marginTop: 8, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4, backgroundColor: color.blue },
  more: { marginTop: 14, gap: 10, paddingBottom: 4 },
});
