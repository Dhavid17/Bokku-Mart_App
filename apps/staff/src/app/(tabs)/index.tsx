import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { product } from '@bokku/shared/catalog';
import { tick } from '@bokku/shared/feel';
import { Button, Gap, Press, Pulse, Rise, Txt } from '@bokku/shared/kit';
import { plural } from '@bokku/shared/money';
import { Pack } from '@bokku/shared/pack';
import { store } from '@bokku/shared/stores';
import { color, radius, soft } from '@bokku/shared/theme';
import { waitWords, walk } from '@/lib/rules';
import { useStaff } from '@/lib/store';
import type { Job } from '@/lib/types';
import { Frame } from '@/ui/frame';

function Card({ j, now }: { j: Job; now: number }) {
  const n = j.lines.reduce((s, l) => s + l.qty, 0);
  const left = j.lines.filter((l) => l.state === 'waiting').length;
  const late = j.status === 'paid' && now - j.at >= 15 * 60_000;
  return (
    <Press dip={0.985} accessibilityLabel={`${j.who}, ${plural(n, 'item')}`} onPress={() => { tick(); router.push(`/order/${j.id}`); }}
      style={[{ backgroundColor: color.paper, borderRadius: radius.card, padding: 16, marginBottom: 10 }, soft]}>
      <View style={{ flexDirection: 'row', alignItems: 'flex-end' }}>
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4, marginBottom: 6,
            backgroundColor: j.status === 'ready' ? color.blueSoft : late ? '#FDE7E8' : color.yellowSoft }}>
            {j.status === 'paid' && <Pulse c={late ? color.red : '#E0A100'} size={7} />}
            <Txt v="ticket" c={late ? color.red : color.ink}>{j.status === 'ready' ? (j.code ? `Code ${j.code}` : 'Waiting to be collected') : waitWords(j.at, now)}</Txt>
          </View>
          <Txt v="title">{j.who || 'Shopper'}</Txt>
          <Txt v="small" c={color.inkSoft}>{j.status === 'ready' ? `${plural(j.bags ?? 1, 'bag')} ready` : j.status === 'packing' ? (j.mine ? `${plural(left, 'item')} left to find` : 'Someone is packing this') : plural(n, 'item')}</Txt>
        </View>
        <View style={{ flexDirection: 'row' }}>
          {walk(j.lines).slice(0, 3).map((l) => { const p = product(l.id); return <Pack key={l.id} kind={p.kind} tone={p.tone} label={p.label} size={50} />; })}
        </View>
      </View>
    </Press>
  );
}

export default function Queue() {
  const { jobs, storeId, problem, loading, load } = useStaff();
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 20_000); return () => clearInterval(t); }, []);
  const byAge = [...jobs].sort((a, b) => a.at - b.at);
  const mine = byAge.filter((j) => j.status === 'packing');
  const waiting = byAge.filter((j) => j.status === 'paid');
  const ready = byAge.filter((j) => j.status === 'ready');
  const part = (title: string, list: Job[]) => list.length > 0 && (
    <View key={title}>
      <Gap h={18} />
      <Txt v="small" c={color.inkSoft} accessibilityRole="header">{title}</Txt>
      <Gap h={10} />
      {list.map((j, i) => <Rise key={j.id} i={i}><Card j={j} now={now} /></Rise>)}
    </View>
  );
  return (
    <Frame title={waiting.length ? `${plural(waiting.length, 'order')} to pack` : 'All packed'} note={store(storeId).name}>
      {!!problem && (
        <View style={{ gap: 10, paddingTop: 14 }}>
          <Txt c={color.red}>{problem}</Txt>
          <Button tone="quiet" label="Try again" onPress={() => void load()} />
        </View>
      )}
      {part('Being packed', mine)}
      {part('Longest wait first', waiting)}
      {part('Ready to collect', ready)}
      {!jobs.length && !loading && !problem && <Txt c={color.inkSoft} style={{ paddingTop: 18 }}>No orders right now. A new one will show here and your phone will ring.</Txt>}
    </Frame>
  );
}
