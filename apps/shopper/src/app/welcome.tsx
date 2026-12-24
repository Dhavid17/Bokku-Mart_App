import { router } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, View } from 'react-native';
import Animated, { FadeIn, FadeInRight, FadeOutLeft, useAnimatedStyle, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Aura } from '@bokku/shared/aura';
import { Field, Link } from '@bokku/shared/auth';
import { product } from '@bokku/shared/catalog';
import { done, tick } from '@bokku/shared/feel';
import { Float } from '@bokku/shared/float';
import { Button, Glyph, Press, Price, Pulse, Rise, Row, Txt } from '@bokku/shared/kit';
import { hasServer, switchMode } from '@bokku/shared/mode';
import { Pack } from '@bokku/shared/pack';
import { live } from '@bokku/shared/server';
import { stores } from '@bokku/shared/stores';
import { color, gutter, lift, radius, soft } from '@bokku/shared/theme';
import { allow, tell } from '@/lib/notices';
import { useApp } from '@/state/store';
import { maxWidth, usePage } from '@/ui/shelf';

// Three short slides, then two questions: which store, and what to call you.
// Every step can be skipped, and nothing asks for an account until you pay.

function Packs() {
  const page = usePage();
  return (
    <View style={{ alignItems: 'center' }}>
      <Row style={{ gap: 4, alignItems: 'flex-end' }}>
        {['milkpowder', 'bread', 'oil1'].map((id, i) => {
          const p = product(id);
          return <Float key={id} i={i}><Pack kind={p.kind} tone={p.tone} label={p.label} size={Math.min(page * 0.25, 128)} /></Float>;
        })}
      </Row>
      <View style={st.floor} />
    </View>
  );
}

function PassArt() {
  return (
    <Float lift={6}>
      <View style={[st.pass, lift]}>
        <Row style={{ gap: 8 }}><Pulse /><Txt v="small" c={color.inkSoft}>Paid. Works for 30 minutes</Txt></Row>
        <View style={st.qr}>
          {Array.from({ length: 36 }, (_, i) => (
            <View key={i} style={[st.cell, { opacity: [0, 3, 5, 6, 8, 11, 12, 14, 17, 19, 22, 23, 25, 28, 30, 33, 35].includes(i) ? 1 : 0.12 }]} />
          ))}
        </View>
        <Txt v="title" style={{ letterSpacing: 4, textAlign: 'center' }}>7SAUT5</Txt>
      </View>
    </Float>
  );
}

function PointsArt() {
  return (
    <Float lift={6}>
      <View style={st.points}>
        <Txt v="small" c={color.yellow}>Blue member</Txt>
        <Txt v="display" c={color.paper} style={{ fontSize: 40, lineHeight: 46 }}>1,240</Txt>
        <Txt v="small" c="#B8BEDA">points to spend</Txt>
        <View style={st.track}><View style={st.fill} /></View>
        <Row style={{ justifyContent: 'space-between', marginTop: 12 }}>
          <Txt v="small" c="#B8BEDA">Wallet</Txt>
          <Price n={15000} size={18} c={color.paper} />
        </Row>
      </View>
    </Float>
  );
}

const slides: { art: () => ReactNode; title: string; body: string }[] = [
  { art: Packs, title: 'We tell you before the milk finishes', body: 'Bokku learns how long rice, oil and milk last in your home and reminds you a day before they run out.' },
  { art: PassArt, title: 'Pay on your phone. Skip the queue.', body: 'Scan as you shop or let us pack it. Pay in the app and show your pass at the door.' },
  { art: PointsArt, title: 'Earn on every trip', body: 'One point for every ₦100, a wallet for one-tap pay and a daily price game with more points.' },
];

function Dots({ at, of }: { at: number; of: number }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }} accessible accessibilityLabel={`Step ${at + 1} of ${of}`}>
      {Array.from({ length: of }, (_, i) => <Dot key={i} on={i === at} />)}
    </View>
  );
}

function Dot({ on }: { on: boolean }) {
  const a = useAnimatedStyle(() => ({ width: withSpring(on ? 22 : 7, { damping: 18 }), backgroundColor: on ? color.blue : '#CBD0E2' }), [on]);
  return <Animated.View style={[{ height: 7, borderRadius: 4 }, a]} />;
}

export default function Welcome() {
  const { top, bottom } = useSafeAreaInsets();
  const { greet, post, setStore, storeId } = useApp();
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const total = slides.length + 2;
  const next = () => { tick(); setStep((s) => Math.min(s + 1, total - 1)); };
  const back = () => { tick(); setStep((s) => Math.max(0, s - 1)); };

  const start = async (messages: boolean) => {
    done();
    const first = name.trim().split(/\s+/)[0] ?? '';
    const hello = {
      kind: 'orders' as const, url: '/',
      title: first ? `Welcome to Bokku Mart, ${first}` : 'Welcome to Bokku Mart',
      body: 'Write your list the way you say it and we will fill the basket.',
    };
    post(hello);
    const ok = messages && (await allow());
    greet(name);
    router.replace('/');
    if (ok) setTimeout(() => void tell(hello), 2500);
  };

  const slide = step < slides.length ? slides[step] : null;
  const Art = slide?.art;

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: color.wall }}>
      <Aura name="welcome" />
      <View style={[st.top, { paddingTop: top + 10 }]}>
        <View style={{ width: 44 }}>
          {step > 0 && <Press accessibilityLabel="Back" dip={0.9} onPress={back} style={[st.round, soft]}><Glyph name="back" size={20} /></Press>}
        </View>
        <Dots at={step} of={total} />
        <View style={{ width: 44, alignItems: 'flex-end' }}>
          {step < slides.length && (
            <Press accessibilityLabel="Skip the tour" hitSlop={10} onPress={() => { tick(); setStep(slides.length); }}><Txt v="strong" c={color.inkSoft}>Skip</Txt></Press>
          )}
        </View>
      </View>

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, paddingBottom: 8 }}>
        <Animated.View key={step} entering={FadeInRight.duration(320)} exiting={FadeOutLeft.duration(160)} style={[st.page, { flex: 1 }]}>
          {slide && Art ? (
            <>
              <View style={st.stage}><Art /></View>
              <View style={st.words}>
                {!live && hasServer && step === 0 && <View style={st.demo}><Txt v="ticket">This is the demo</Txt></View>}
                <Rise><Txt v="display" accessibilityRole="header" style={{ fontSize: 32, lineHeight: 38 }}>{slide.title}</Txt></Rise>
                <Rise i={1}><Txt c={color.inkSoft}>{slide.body}</Txt></Rise>
              </View>
            </>
          ) : step === slides.length ? (
            <View style={st.words}>
              <Rise><Txt v="display" accessibilityRole="header">Choose your store</Txt></Rise>
              <Rise i={1}><Txt c={color.inkSoft}>Prices, stock and pickup times follow this store. Change it any time from the menu.</Txt></Rise>
              <View accessibilityRole="radiogroup" style={[st.list, soft]}>
                {stores.map((x, i) => {
                  const on = x.id === storeId;
                  return (
                    <Press key={x.id} dip={0.99} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on}
                      onPress={() => { tick(); setStore(x.id); }} style={[st.store, i > 0 && st.rule]}>
                      <View style={{ flex: 1 }}>
                        <Txt v="strong">{x.name}</Txt>
                        <Txt v="small" c={color.inkSoft} numberOfLines={1}>{x.address}</Txt>
                      </View>
                      <View style={[st.radio, on && st.radioOn]}>{on && <Animated.View entering={FadeIn.duration(140)}><Glyph name="check" size={14} w={3} c={color.paper} /></Animated.View>}</View>
                    </Press>
                  );
                })}
              </View>
            </View>
          ) : (
            <View style={st.words}>
              <Rise><Txt v="display" accessibilityRole="header">Nearly finished</Txt></Rise>
              <Rise i={1}><Txt c={color.inkSoft}>Messages are for orders, things running low and a basket you left. You choose which ones, any time.</Txt></Rise>
              <Rise i={2}><Field label="What should we call you?" value={name} onChangeText={setName} autoComplete="given-name" maxLength={40} returnKeyType="done" placeholder="Your first name" /></Rise>
            </View>
          )}
        </Animated.View>
      </ScrollView>

        <View style={[st.page, { gap: 10, paddingTop: 12, paddingBottom: Math.max(bottom, 12) + 8 }]}>
          {step < total - 1 ? (
            <Button label={step === slides.length ? 'Continue' : 'Next'} onPress={next} />
          ) : (
            <>
              <Button label="Turn on messages" onPress={() => void start(true)} />
              <Button tone="quiet" label="Not now" onPress={() => void start(false)} />
            </>
          )}
          {live && step === 0 && <View style={{ alignItems: 'center' }}><Link label="Just looking? Try the demo" onPress={() => void switchMode('demo')} /></View>}
        </View>
    </KeyboardAvoidingView>
  );
}

const st = StyleSheet.create({
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: gutter, minHeight: 54 },
  round: { width: 44, height: 44, borderRadius: 22, backgroundColor: color.paper, alignItems: 'center', justifyContent: 'center' },
  page: { width: '100%', maxWidth, alignSelf: 'center', paddingHorizontal: gutter },
  stage: { flex: 1, minHeight: 260, justifyContent: 'center', alignItems: 'center' },
  words: { gap: 12, paddingTop: 8 },
  floor: { width: '70%', height: 16, borderRadius: 999, backgroundColor: 'rgba(27, 42, 128, 0.07)', marginTop: 8 },
  pass: { width: 230, backgroundColor: color.paper, borderRadius: 28, padding: 20, gap: 14, alignItems: 'center' },
  qr: { width: 132, height: 132, flexDirection: 'row', flexWrap: 'wrap' },
  cell: { width: 22, height: 22, borderRadius: 5, backgroundColor: color.ink },
  points: { width: 260, backgroundColor: color.ink, borderRadius: radius.card, padding: 22 },
  track: { height: 6, borderRadius: 3, backgroundColor: color.night, marginTop: 14, overflow: 'hidden' },
  fill: { width: '62%', height: 6, borderRadius: 3, backgroundColor: color.yellow },
  demo: { alignSelf: 'flex-start', backgroundColor: color.yellow, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  list: { backgroundColor: color.paper, borderRadius: radius.card, paddingHorizontal: 16, marginTop: 8 },
  store: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 62 },
  rule: { borderTopWidth: StyleSheet.hairlineWidth * 2, borderTopColor: color.line },
  radio: { width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: '#CBD0E2', alignItems: 'center', justifyContent: 'center' },
  radioOn: { backgroundColor: color.blue, borderColor: color.blue },
});
