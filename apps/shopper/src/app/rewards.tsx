import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';

import { SignIn, useSession } from '@bokku/shared/auth';
import { product } from '@bokku/shared/catalog';
import { done, tick } from '@bokku/shared/feel';
import { Button, Gap, Glyph, Press, Rise, Row, Txt, useRoll } from '@bokku/shared/kit';
import { digits, naira, plural } from '@bokku/shared/money';
import { Pack } from '@bokku/shared/pack';
import { POINTS_STEP, perks, type Task } from '@bokku/shared/rewards';
import { live } from '@bokku/shared/server';
import { color, radius, soft } from '@bokku/shared/theme';
import { claim, loadRewards, redeem, useRewards } from '@/lib/rewards';
import { useApp } from '@/state/store';
import { Page } from '@/ui/page';
import { History } from '@/ui/history';

function Bar({ part, on = color.blue, off = color.line }: { part: number; on?: string; off?: string }) {
  const w = useAnimatedStyle(() => ({ width: withTiming(`${Math.max(0, Math.min(1, part)) * 100}%`, { duration: 320 }) }), [part]);
  return (
    <View style={[s.track, { backgroundColor: off }]}>
      <Animated.View style={[s.fill, { backgroundColor: on }, w]} />
    </View>
  );
}

function Roll({ n }: { n: number }) {
  return <Txt v="display" c={color.paper} style={{ fontSize: 40, lineHeight: 46, fontVariant: ['tabular-nums'] }}>{digits(useRoll(n))}</Txt>;
}

function TaskRow({ t, busy, onClaim }: { t: Task; busy: boolean; onClaim: () => void }) {
  const ready = t.progress >= t.goal;
  const counted = t.goal >= 1000 ? `${naira(t.progress)} of ${naira(t.goal)}` : `${t.progress} of ${t.goal}`;
  return (
    <View style={s.task} accessible={!ready || t.claimed} accessibilityLabel={`${t.title}. ${t.claimed ? 'Done' : counted}. ${t.points} points`}>
      <Row style={{ gap: 12, alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Txt v="strong">{t.title}</Txt>
          <Txt v="small" c={color.inkSoft}>{t.note}</Txt>
        </View>
        <Txt v="head" c={t.claimed ? color.inkSoft : color.blue}>+{t.points}</Txt>
      </Row>
      {t.claimed ? (
        <Row style={{ gap: 6, marginTop: 10 }}><Glyph name="check" c={color.blue} size={20} /><Txt v="small">Done. New tasks on Monday.</Txt></Row>
      ) : ready ? (
        <Button label={`Get ${t.points} points`} disabled={busy} onPress={onClaim} style={{ marginTop: 12, minHeight: 48 }} />
      ) : (
        <View style={{ marginTop: 10, gap: 6 }}>
          <Bar part={t.progress / t.goal} />
          <Txt v="small" c={color.inkSoft}>{counted}</Txt>
        </View>
      )}
    </View>
  );
}

export default function RewardsPage() {
  const { session, ready } = useSession();
  const r = useRewards();
  const say = useApp((x) => x.say);
  const [busy, setBusy] = useState(false);
  useEffect(() => { void loadRewards(); }, [session?.user.id]);

  if (live && ready && !session) return <Page title="Rewards"><SignIn note="Sign in to collect points on every trip." /></Page>;
  if (!r) return <Page title="Rewards"><Txt>One moment</Txt></Page>;

  const act = async (f: () => Promise<number>, words: (n: number) => string) => {
    setBusy(true);
    try { const n = await f(); done(); say(words(n)); }
    catch (e) { say(e instanceof Error ? e.message : 'Try again.'); }
    finally { setBusy(false); }
  };
  const blocks = Math.floor(r.points / POINTS_STEP);
  const pair = ['malt', 'tea'].map(product);
  const left = r.tasks.filter((t) => !t.claimed).length;

  return (
    <Page title="Rewards" note={perks[r.level]}>
      <View style={s.card}>
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <View>
            <Txt v="small" c={color.yellow}>{r.level} member</Txt>
            <Roll n={r.points} />
            <Txt v="strong" c={color.paper}>points to spend</Txt>
          </View>
          <Txt v="small" c="#B8BEDA" style={{ textAlign: 'right', maxWidth: 150 }}>{blocks ? `Worth ${naira(blocks * POINTS_STEP)} in your wallet` : `${POINTS_STEP - r.points} more for your first ${naira(POINTS_STEP)}`}</Txt>
        </Row>
        {r.next !== null && (
          <View style={{ marginTop: 18, gap: 6 }}>
            <Bar part={r.earned / r.next} on={color.yellow} off={color.night} />
            <Txt v="small" c="#B8BEDA">{digits(r.next - r.earned)} more points this year to reach {r.level === 'Blue' ? 'Silver' : 'Gold'}</Txt>
          </View>
        )}
      </View>
      {blocks > 0 && (
        <Button tone="yellow" disabled={busy} label={`Turn ${digits(blocks * POINTS_STEP)} points into money`} price={blocks * POINTS_STEP}
          onPress={() => void act(() => redeem(blocks), (n) => `${naira(n)} is in your wallet`)} style={{ marginTop: 10 }} />
      )}

      <Press dip={0.98} accessibilityLabel={`Cheaper Pick. ${r.playedToday ? 'Played today' : 'Play today'}`} onPress={() => { tick(); router.push('/game'); }} style={s.game}>
        <View style={{ flex: 1, gap: 4, paddingBottom: 18 }}>
          <Txt v="small" c={color.yellow}>{r.playedToday ? 'Played today' : 'Daily game'}</Txt>
          <Txt v="title" c={color.paper}>Cheaper Pick</Txt>
          <Txt v="small" c="#DCE2FF">{r.playedToday ? 'New pairs tomorrow.' : 'Which one costs less? Five pairs, up to 30 points.'}</Txt>
          {r.streak > 0 && <Txt v="strong" c={color.paper}>{plural(r.streak, 'day')} in a row</Txt>}
        </View>
        {pair.map((p) => <Pack key={p.id} kind={p.kind} tone={p.tone} label={p.label} size={58} />)}
      </Press>

      <Gap h={28} />
      <Txt v="title" accessibilityRole="header">This week</Txt>
      <Txt c={color.inkSoft} style={{ marginTop: 2 }}>{left ? `${plural(left, 'task')} left. They start again every Monday.` : 'All done. New tasks on Monday.'}</Txt>
      <Gap h={12} />
      <View style={[s.list, soft]}>
        {r.tasks.map((t, i) => (
          <Rise key={t.id} i={i} style={i > 0 ? s.rule : null}>
            <TaskRow t={t} busy={busy} onClaim={() => void act(() => claim(t.id), (n) => `${n} points are yours`)} />
          </Rise>
        ))}
      </View>

      <Gap h={28} />
      <Txt v="title" accessibilityRole="header">Points history</Txt>
      <Gap h={4} />
      <History list={r.pointsLog} money={false} />
    </Page>
  );
}

const s = StyleSheet.create({
  card: { backgroundColor: color.ink, borderRadius: radius.card, padding: 22, overflow: 'hidden' },
  track: { height: 8, borderRadius: 4, overflow: 'hidden' },
  fill: { height: 8, borderRadius: 4 },
  game: { marginTop: 12, backgroundColor: color.blue, borderRadius: radius.card, paddingLeft: 20, paddingRight: 10, paddingTop: 18, flexDirection: 'row', alignItems: 'flex-end', minHeight: 124, overflow: 'hidden' },
  list: { backgroundColor: color.paper, borderRadius: radius.card, paddingHorizontal: 16 },
  rule: { borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: color.line },
  task: { paddingVertical: 16 },
});
