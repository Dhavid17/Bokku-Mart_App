import { router } from 'expo-router';
import { randomUUID } from 'expo-crypto';
import * as WebBrowser from 'expo-web-browser';
import { useEffect, useRef, useState } from 'react';
import { Share, StyleSheet, TextInput, View } from 'react-native';
import Animated, { FadeOut, LinearTransition } from 'react-native-reanimated';

import { betterSize, product } from '@bokku/shared/catalog';
import { store } from '@bokku/shared/stores';
import { count, suggestSwap, total } from '@bokku/shared/budget';
import { done, tick } from '@bokku/shared/feel';
import { digits, listWords, naira, plural } from '@bokku/shared/money';
import { account, live } from '@bokku/shared/server';
import { writeList } from '@/lib/reader';
import { loadOrders, payLive } from '@/lib/sync';
import { useRewards } from '@/lib/rewards';
import { pointsFor } from '@bokku/shared/rewards';
import { useApp, useUi } from '@/state/store';
import { Button, Gap, IconButton, Glyph, Press, Price, Row, Stepper, Txt } from '@bokku/shared/kit';
import { Meter } from '@bokku/shared/meter';
import { Pack } from '@bokku/shared/pack';
import { Screen, useFoot } from '@/ui/screen';
import { maxWidth } from '@/ui/shelf';
import { color, font, gutter, radius, soft } from '@bokku/shared/theme';

export default function Basket() {
  const { basket, budget, setBudget, setQty, swap, storeId, checkout, ifMissing, stock, say, practice, payWith } = useApp();
  const rewards = useRewards();
  const balance = rewards?.balance ?? 0;
  const [busy, setBusy] = useState(false);
  // Kept until the order goes through, so a double tap or a retry never makes two orders.
  const key = useRef('');
  const { budgeting, open } = useUi();
  const under = useFoot();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [mode, setMode] = useState<'aisle' | 'collect'>('aisle');
  const ids = Object.keys(basket);
  const sum = total(basket);
  const byWallet = payWith === 'wallet' && balance >= sum;
  const n = count(basket);
  const tip = budget ? suggestSwap(basket, budget) : null;

  const edit = () => { setDraft(budget ? String(budget) : ''); setEditing(true); };
  useEffect(() => { if (budgeting) edit(); }, [budgeting]);
  const save = () => { const v = Number(draft.replace(/\D/g, '')); setBudget(v > 0 ? v : null); setEditing(false); };

  const gone = ids.filter((id) => stock[id] === 'none');

  const pay = async () => {
    if (!live) { done(); router.push(`/pass/${checkout(mode, byWallet)}`); return; }
    if (!(await account.signedIn())) { router.push('/account'); return; }
    setBusy(true);
    try {
      key.current ||= randomUUID();
      const { id, url } = await payLive(mode, key.current, byWallet);
      if (url) await WebBrowser.openBrowserAsync(url);
      // The webhook, not this phone, decides whether it was paid.
      for (let i = 0; i < 6; i++) {
        await loadOrders();
        const o = useApp.getState().orders.find((x) => x.id === id);
        if (o && o.status !== 'awaiting_payment') {
          key.current = '';
          useApp.setState({ basket: {} });
          done();
          router.push(`/pass/${o.code}`);
          return;
        }
        await new Promise((f) => setTimeout(f, 2500));
      }
      say('Payment not confirmed yet. If you paid, your pass will show under past trips.');
    } catch (e) {
      key.current = '';
      say(e instanceof Error ? e.message : 'That did not go through. Try again.');
    } finally {
      setBusy(false);
    }
  };
  const share = () => Share.share({ message: writeList(basket) }).catch(() => {});

  return (
    <View style={{ flex: 1 }}>
      <Screen
        title={n ? `${naira(sum)} for ${plural(n, 'item')}` : 'Basket'}
        foot={n ? 72 : 0}
        top={
          <View style={{ paddingHorizontal: gutter }}>
            <Gap h={10} />
            {n ? (
              <>
                <Price n={sum} size={52} roll />
                <Row style={{ justifyContent: 'space-between' }}>
                  <Txt v="strong">{plural(n, 'item')} from {store(storeId).name}</Txt>
                  <IconButton name="share" label="Share this list" bg={color.paper} onPress={share} />
                </Row>
              </>
            ) : <Txt v="display" accessibilityRole="header">Your basket is empty</Txt>}
            <Gap h={16} />
            {editing ? (
              <Row style={{ gap: 10 }}>
                <View style={s.field}>
                  <Txt v="head">₦</Txt>
                  <TextInput
                    autoFocus
                    value={draft ? digits(Number(draft)) : ''}
                    onChangeText={(t) => setDraft(t.replace(/\D/g, '').slice(0, 7))}
                    onSubmitEditing={save}
                    keyboardType="number-pad"
                    placeholder="20,000"
                    placeholderTextColor={color.inkSoft}
                    accessibilityLabel="Budget in naira"
                    style={s.input}
                  />
                </View>
                <Button label="Save" onPress={save} />
              </Row>
            ) : budget ? (
              <Press dip={0.99} accessibilityHint="Change your budget" onPress={edit}><Meter spent={sum} budget={budget} /></Press>
            ) : (
              <Press dip={0.98} hitSlop={8} onPress={edit} style={{ alignSelf: 'flex-start', paddingVertical: 4 }}>
                <View style={s.budget}><Glyph name="plus" size={16} c={color.blue} /><Txt v="strong" c={color.blue}>Set a budget for this trip</Txt></View>
              </Press>
            )}
          </View>
        }
      >
        <View style={{ paddingHorizontal: gutter, paddingTop: 12 }}>
          {tip && (
            <View style={s.tip}>
              <Txt v="strong">
                {tip.fits
                  ? `Take the ${tip.to.size} ${tip.to.short} instead and you are back under budget.`
                  : `Take the ${tip.to.size} ${tip.to.short} instead to bring it closer.`}
              </Txt>
              <Button label={`Swap and save ${naira(tip.saves)}`} onPress={() => { done(); swap(tip); }} />
            </View>
          )}
          {!tip && !!budget && sum > budget && (
            <View style={s.tip}><Txt v="strong">Nothing here comes in a smaller size. Take something out to get back under.</Txt></View>
          )}
          {gone.length > 0 && (
            <View style={s.tip}>
              <Txt v="strong">{listWords(gone.map((id) => product(id).short))} {gone.length === 1 ? 'is' : 'are'} finished at {store(storeId).name} today.</Txt>
              <Button label="Take out what is finished" onPress={() => gone.forEach((id) => setQty(id, 0))} />
            </View>
          )}
          {!n && (
            <View style={{ gap: 16, paddingTop: 12 }}>
              <Txt>Write your list the way you would send it on WhatsApp and we will pick everything off the shelf for you.</Txt>
              <Button label="Write a list" onPress={() => open({ searching: true })} />
            </View>
          )}
          {ids.map((id) => {
            const p = product(id);
            const better = betterSize(p);
            return (
              <Animated.View key={id} layout={LinearTransition.duration(180)} exiting={FadeOut.duration(120)} style={s.line}>
                <Press accessibilityLabel={`${p.name}, details`} onPress={() => router.push(`/product/${id}`)}>
                  <View style={s.thumb}><Pack kind={p.kind} tone={p.tone} label={p.label} size={50} middle /></View>
                </Press>
                <View style={{ flex: 1, gap: 5 }}>
                  <Row style={{ gap: 10, alignItems: 'flex-start' }}>
                    <View style={{ flex: 1 }}>
                      <Txt v="strong" numberOfLines={1}>{p.name}</Txt>
                      <Txt v="small" c={color.inkSoft}>{p.size}</Txt>
                    </View>
                    <Price n={p.price * basket[id]} size={19} roll />
                  </Row>
                  <Row style={{ justifyContent: 'space-between', gap: 10 }}>
                    <Stepper qty={basket[id]} name={p.short} onChange={(q) => setQty(id, q)} />
                    {better && !budget && <Txt v="ticket" c={color.inkSoft} style={{ flex: 1, textAlign: 'right' }}>{better.other.size} is cheaper per {better.other.unit}</Txt>}
                  </Row>
                </View>
              </Animated.View>
            );
          })}
          {n > 0 && (
            <View accessibilityRole="radiogroup" style={{ marginTop: 22 }}>
              <Txt v="title" accessibilityRole="header">How you want it</Txt>
              <Gap h={6} />
              {([
                ['aisle', 'Pay here and walk out', 'You have picked it. Pay, then show your pass at the door.'],
                ['collect', 'Pack it for me', `Collect from ${store(storeId).name} when the store says it is ready.`],
              ] as const).map(([id, title, note]) => (
                <Press key={id} dip={0.99} accessibilityRole="radio" accessibilityState={{ checked: mode === id }} aria-checked={mode === id} onPress={() => { tick(); setMode(id); }} style={[s.mode, mode === id && s.on]}>
                  <View style={{ flex: 1 }}>
                    <Txt v="strong">{title}</Txt>
                    <Txt v="small" c={color.inkSoft}>{note}</Txt>
                  </View>
                  {mode === id && <View style={s.tick}><Glyph name="check" size={14} w={3} c={color.paper} /></View>}
                </Press>
              ))}
              {mode === 'collect' && (
                <View style={{ marginTop: 22 }}>
                  <Txt v="title" accessibilityRole="header">If something is finished</Txt>
                  <Gap h={6} />
                  {([['swap', 'Give me something close', 'You never pay more. If it costs less, you get the difference.'], ['refund', 'Leave it out', 'You get the money for it back.']] as const).map(([id, title, note]) => (
                    <Press key={id} dip={0.99} accessibilityRole="radio" accessibilityState={{ checked: ifMissing === id }} aria-checked={ifMissing === id} onPress={() => { tick(); useApp.setState({ ifMissing: id }); }} style={[s.mode, ifMissing === id && s.on]}>
                      <View style={{ flex: 1 }}>
                        <Txt v="strong">{title}</Txt>
                        <Txt v="small" c={color.inkSoft}>{note}</Txt>
                      </View>
                      {ifMissing === id && <View style={s.tick}><Glyph name="check" size={14} w={3} c={color.paper} /></View>}
                    </Press>
                  ))}
                </View>
              )}
              <View style={{ marginTop: 22 }}>
                <Txt v="title" accessibilityRole="header">How you pay</Txt>
                <Gap h={6} />
                {([
                  ['card', 'Card or bank transfer', live && !practice ? 'On Paystack. We never see your card.' : 'This is a demo. No money will leave your account.'],
                  ['wallet', rewards ? `Bokku wallet, ${naira(balance)}` : 'Bokku wallet', !rewards ? 'Sign in to use your wallet.' : balance >= sum ? `${naira(balance - sum)} left after this. One tap, no card.` : `Add ${naira(sum - balance)} to pay with it.`],
                ] as const).map(([id, title, note]) => {
                  const on = id === 'card' ? !byWallet : byWallet;
                  const short = id === 'wallet' && balance < sum;
                  return (
                    <Press key={id} dip={0.99} accessibilityRole="radio" accessibilityState={{ checked: on }} aria-checked={on}
                      onPress={() => { tick(); if (short && rewards) { router.push('/wallet'); return; } if (rewards || id === 'card') useApp.setState({ payWith: id }); }}
                      style={[s.mode, on && s.on]}>
                      <View style={{ flex: 1 }}>
                        <Txt v="strong">{title}</Txt>
                        <Txt v="small" c={short ? color.blue : color.inkSoft}>{note}</Txt>
                      </View>
                      {on && <View style={s.tick}><Glyph name="check" size={14} w={3} c={color.paper} /></View>}
                    </Press>
                  );
                })}
              </View>
              <Txt v="small" c={color.inkSoft} style={{ marginTop: 12 }}>You earn about {pointsFor(sum, rewards?.level ?? 'Blue')} points on this trip.</Txt>
            </View>
          )}
        </View>
      </Screen>
      {n > 0 && !editing && (
        <View style={[s.dock, { paddingBottom: under }]}>
          <Button disabled={busy || gone.length > 0} label={busy ? 'One moment' : `${byWallet ? 'Pay from wallet' : 'Pay'}${mode === 'aisle' ? ' and get pass' : ' and pack it'}`} price={sum} onPress={pay} style={{ width: '100%', maxWidth: maxWidth - gutter * 2 }} />
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  field: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: color.paper, borderWidth: 1, borderColor: color.line, borderRadius: radius.pill, paddingHorizontal: 18, height: 54 },
  input: { flex: 1, height: 54, fontFamily: font.semi, fontSize: 17, color: color.ink, minWidth: 0 },
  budget: { flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: color.blueSoft, borderRadius: radius.pill, paddingHorizontal: 14, paddingVertical: 9 },
  tip: { backgroundColor: color.yellowSoft, padding: 16, borderRadius: radius.chip + 2, gap: 14, marginBottom: 12 },
  line: { flexDirection: 'row', gap: 14, padding: 10, paddingRight: 14, alignItems: 'center', backgroundColor: color.paper, borderRadius: radius.chip + 4, marginBottom: 10, ...soft },
  thumb: { width: 72, height: 72, borderRadius: radius.chip, backgroundColor: '#F1F4FD', alignItems: 'center', justifyContent: 'center' },
  mode: { paddingHorizontal: 16, paddingVertical: 14, borderRadius: radius.chip + 2, flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 68, backgroundColor: color.paper, borderWidth: 1.5, borderColor: color.line, marginBottom: 8 },
  on: { borderColor: color.blue, backgroundColor: '#F7F8FF' },
  tick: { width: 24, height: 24, borderRadius: 12, backgroundColor: color.blue, alignItems: 'center', justifyContent: 'center' },
  dock: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingTop: 10, paddingHorizontal: gutter, alignItems: 'center', backgroundColor: 'rgba(244, 246, 251, 0.95)' },
});
