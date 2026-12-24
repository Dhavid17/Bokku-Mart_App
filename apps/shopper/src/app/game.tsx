import { router } from 'expo-router';
import { useEffect, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeOut, SlideInRight, useReducedMotion, ZoomIn } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { SignIn, useSession } from '@bokku/shared/auth';
import { product } from '@bokku/shared/catalog';
import { done, thud, tick } from '@bokku/shared/feel';
import { Button, Glyph, IconButton, Press, Price, Row, Txt } from '@bokku/shared/kit';
import { Pack } from '@bokku/shared/pack';
import { scoreOf } from '@bokku/shared/rewards';
import { live } from '@bokku/shared/server';
import { color, gutter, radius } from '@bokku/shared/theme';
import { Aura } from '@bokku/shared/aura';
import { gameToday, playGame, type Game } from '@/lib/rewards';
import { useApp } from '@/state/store';
import { maxWidth } from '@/ui/shelf';

const leave = () => (router.canGoBack() ? router.back() : router.replace('/rewards'));

function Card({ id, onPick, mark, showPrice }: { id: string; onPick?: () => void; mark?: 'right' | 'wrong' | 'picked'; showPrice?: boolean }) {
  const p = product(id);
  const edge = mark === 'right' ? color.yellow : mark === 'wrong' ? color.red : 'transparent';
  const label = `${p.name}, ${p.size}${showPrice ? `, ${p.price} naira` : ''}`;
  const Box = ({ children }: { children: ReactNode }) => onPick
    ? <Press dip={0.95} accessibilityLabel={label} onPress={onPick} style={[s.card, { borderColor: edge }]}>{children}</Press>
    : <View accessible accessibilityLabel={label} style={[s.card, { borderColor: edge }]}>{children}</View>;
  return (
    <Box>
      <View style={{ alignItems: 'center', height: 96, justifyContent: 'flex-end' }}>
        <Pack kind={p.kind} tone={p.tone} label={p.label} size={88} />
      </View>
      <Txt v="strong" numberOfLines={2} style={{ textAlign: 'center', marginTop: 10 }}>{p.name}</Txt>
      <Txt v="small" c={color.inkSoft} style={{ textAlign: 'center' }}>{p.size}</Txt>
      {showPrice && <View style={{ alignItems: 'center', marginTop: 6 }}><Price n={p.price} size={24} /></View>}
    </Box>
  );
}

export default function CheaperPick() {
  const { top, bottom } = useSafeAreaInsets();
  const { session, ready } = useSession();
  const say = useApp((x) => x.say);
  const still = useReducedMotion();
  const [game, setGame] = useState<Game | null>(null);
  const [picks, setPicks] = useState<string[]>([]);
  const [result, setResult] = useState<{ score: number; points: number; answers: string[] } | null>(null);
  const [problem, setProblem] = useState('');

  useEffect(() => {
    if (live && !session) return;
    gameToday().then((g) => {
      setGame(g);
      if (g.played && g.picks && g.answers) { setPicks(g.picks); setResult({ ...scoreOf(g.picks, g.answers), answers: g.answers }); }
    }, (e) => setProblem(e instanceof Error ? e.message : 'Try again.'));
  }, [session?.user.id]);

  if (live && ready && !session) {
    return <View style={[s.page, { paddingTop: top + 8, backgroundColor: color.paper }]}><View style={s.inner}><SignIn note="Sign in to play and keep your points." /></View></View>;
  }

  const pick = async (id: string) => {
    if (!game || result) return;
    tick();
    const next = [...picks, id];
    setPicks(next);
    if (next.length < game.rounds.length) return;
    try {
      const r = await playGame(next);
      if (r.score >= 4) done(); else thud();
      setResult(r);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Try again.');
      say(e instanceof Error ? e.message : 'Try again.');
    }
  };

  const round = picks.length;
  const pair = game?.rounds[round];
  const enter = still ? undefined : SlideInRight.duration(260);

  return (
    <View style={[s.page, { paddingTop: top + 8 }]}>
      <Aura tone="night" name="game" />
      <View style={[s.inner, { flex: 1 }]}>
        <Row style={{ justifyContent: 'space-between' }}>
          <IconButton name="close" label="Close the game" bg={color.night} c={color.paper} onPress={leave} />
          {!!game && !result && (
            <View style={{ flexDirection: 'row', gap: 6 }} accessible accessibilityLabel={`Pair ${Math.min(round + 1, 5)} of 5`}>
              {game.rounds.map((_, i) => <View key={i} style={[s.dot, i < round && { backgroundColor: color.yellow }, i === round && { backgroundColor: color.paper }]} />)}
            </View>
          )}
        </Row>

        {!game && !problem && <Txt v="title" c={color.paper} style={{ marginTop: 40 }}>Setting out today’s pairs</Txt>}
        {!!problem && !result && <Txt v="title" c={color.paper} style={{ marginTop: 40 }}>{problem}</Txt>}

        {!!game && !result && pair && (
          <Animated.View key={round} entering={enter} exiting={still ? undefined : FadeOut.duration(120)} style={{ flex: 1, justifyContent: 'center', paddingBottom: bottom + 40 }}>
            <Txt v="small" c={color.yellow}>Pair {round + 1} of {game.rounds.length}</Txt>
            <Txt v="display" c={color.paper} accessibilityRole="header" style={{ marginTop: 6, marginBottom: 22 }}>Which costs less?</Txt>
            <Row style={{ gap: 12, alignItems: 'stretch' }}>
              {pair.map((id) => <Card key={id} id={id} onPick={() => void pick(id)} />)}
            </Row>
            <Txt v="small" c="#B8BEDA" style={{ marginTop: 20 }}>Today’s Bokku prices. Four points for each one you get right, ten more for all five.</Txt>
          </Animated.View>
        )}

        {!!game && !result && !pair && !problem && <Txt v="title" c={color.paper} style={{ marginTop: 40 }}>Counting your answers</Txt>}

        {!!result && game && (
          <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: bottom + 100, paddingTop: 18 }}>
            <Animated.View entering={still ? undefined : ZoomIn.springify().damping(14)}>
              <Txt v="small" c={color.yellow}>{game.played ? 'You played today' : 'Today’s score'}</Txt>
              <Txt v="display" c={color.paper} style={{ fontSize: 64, lineHeight: 66 }}>{result.score} of 5</Txt>
              <Txt v="title" c={color.yellow}>{result.points ? `+${result.points} points` : 'No points this time'}</Txt>
              <Txt c={color.paper} style={{ marginTop: 6 }}>{result.score === 5 ? 'Every one right. You know your prices.' : 'New pairs tomorrow. Here is how they compare.'}</Txt>
            </Animated.View>
            {game.rounds.map(([a, b], i) => {
              const right = result.answers[i];
              const mine = picks[i];
              return (
                <Animated.View key={i} entering={still ? undefined : FadeIn.delay(120 + i * 90)} style={{ marginTop: 18 }}>
                  <Row style={{ gap: 8, marginBottom: 8 }}>
                    <Glyph name={mine === right ? 'check' : 'close'} c={mine === right ? color.yellow : '#FF8A80'} size={20} />
                    <Txt v="strong" c={color.paper}>{mine === right ? 'Right' : `${product(right).short[0].toUpperCase()}${product(right).short.slice(1)} was cheaper`}</Txt>
                  </Row>
                  <Row style={{ gap: 12, alignItems: 'stretch' }}>
                    {[a, b].map((id) => <Card key={id} id={id} showPrice mark={id === right ? 'right' : id === mine ? 'wrong' : undefined} />)}
                  </Row>
                </Animated.View>
              );
            })}
          </ScrollView>
        )}
      </View>
      {!!result && (
        <View style={[s.dock, { paddingBottom: Math.max(bottom, 12) }]}>
          <Button tone="yellow" label="Back to rewards" onPress={leave} style={{ width: '100%', maxWidth: maxWidth - gutter * 2 }} />
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  page: { flex: 1, backgroundColor: color.ink },
  inner: { width: '100%', maxWidth, alignSelf: 'center', paddingHorizontal: gutter },
  dot: { width: 22, height: 6, borderRadius: 3, backgroundColor: color.night },
  card: { flex: 1, backgroundColor: color.paper, borderRadius: radius.card, padding: 14, paddingTop: 18, borderWidth: 3, minHeight: 190 },
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 10, paddingHorizontal: gutter, alignItems: 'center', backgroundColor: 'rgba(14, 20, 51, 0.92)' },
});
