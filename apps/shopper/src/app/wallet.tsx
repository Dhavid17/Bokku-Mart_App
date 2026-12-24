import { router } from 'expo-router';
import { useEffect, useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { SignIn, useSession } from '@bokku/shared/auth';
import { done, tick } from '@bokku/shared/feel';
import { Button, Gap, Press, Price, Row, Txt } from '@bokku/shared/kit';
import { digits, naira } from '@bokku/shared/money';
import { POINTS_STEP, TOPUP } from '@bokku/shared/rewards';
import { live } from '@bokku/shared/server';
import { color, font, radius } from '@bokku/shared/theme';
import { addMoney, loadRewards, redeem, useRewards } from '@/lib/rewards';
import { useApp } from '@/state/store';
import { History } from '@/ui/history';
import { Page } from '@/ui/page';

const quick = [2000, 5000, 10000, 20000];

export default function Wallet() {
  const { session, ready } = useSession();
  const r = useRewards();
  const { say, practice } = useApp();
  const [busy, setBusy] = useState(false);
  const [other, setOther] = useState('');
  useEffect(() => { void loadRewards(); }, [session?.user.id]);

  if (live && ready && !session) return <Page title="Wallet"><SignIn note="Sign in to keep money in your Bokku wallet." /></Page>;

  const add = async (n: number) => {
    setBusy(true);
    try { const said = await addMoney(n); if (said.includes('is in your wallet')) done(); say(said); setOther(''); }
    catch (e) { say(e instanceof Error ? e.message : 'That did not go through. Try again.'); }
    finally { setBusy(false); }
  };
  const swap = async () => {
    if (!r) return;
    setBusy(true);
    try { const n = await redeem(Math.floor(r.points / POINTS_STEP)); done(); say(`${naira(n)} from your points is in your wallet`); }
    catch (e) { say(e instanceof Error ? e.message : 'Try again.'); }
    finally { setBusy(false); }
  };
  const real = live && !practice;

  return (
    <Page title="Wallet" note={real ? 'Pay in one tap at the till or in the app. Refunds land here at once.' : 'Practice money. No card is charged.'}>
      <Txt v="small" c={color.inkSoft}>In your wallet</Txt>
      {r ? <Price n={r.balance} size={56} roll /> : <Txt v="display">One moment</Txt>}
      <Gap h={24} />
      <Txt v="title" accessibilityRole="header">Add money</Txt>
      <Txt c={color.inkSoft} style={{ marginTop: 2 }}>{real ? 'You pay on Paystack. We never see your card.' : `Between ${naira(TOPUP.min)} and ${naira(TOPUP.max)} at a time.`}</Txt>
      <Gap h={12} />
      <View style={s.chips}>
        {quick.map((n) => (
          <Press key={n} disabled={busy || !r} accessibilityLabel={`Add ${naira(n)}`} onPress={() => { tick(); void add(n); }} style={s.chip}>
            <Price n={n} size={19} />
          </Press>
        ))}
      </View>
      <Row style={{ gap: 10, marginTop: 10 }}>
        <View style={s.field}>
          <Txt v="head">₦</Txt>
          <TextInput
            value={other ? digits(Number(other)) : ''}
            onChangeText={(t) => setOther(t.replace(/\D/g, '').slice(0, 6))}
            keyboardType="number-pad"
            placeholder="Other amount"
            placeholderTextColor={color.inkSoft}
            accessibilityLabel="Other amount in naira"
            style={s.input}
          />
        </View>
        <Button tone="ink" label="Add" disabled={busy || !other || !r} onPress={() => void add(Number(other))} />
      </Row>

      <Press dip={0.99} accessibilityLabel={`${r?.points ?? 0} points. Open rewards`} onPress={() => { tick(); router.push('/rewards'); }} style={s.points}>
        <View style={{ flex: 1 }}>
          <Txt v="small" c={color.yellow}>{r?.level ?? 'Blue'} member</Txt>
          <Txt v="title" c={color.paper}>{digits(r?.points ?? 0)} points</Txt>
          <Txt v="small" c="#B8BEDA" style={{ marginTop: 2 }}>Every {POINTS_STEP} points is {naira(POINTS_STEP)} here.</Txt>
        </View>
        <View style={{ backgroundColor: color.yellow, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 8 }}><Txt v="strong">Rewards</Txt></View>
      </Press>
      {!!r && r.points >= POINTS_STEP && (
        <Button tone="yellow" disabled={busy} label={`Turn ${digits(Math.floor(r.points / POINTS_STEP) * POINTS_STEP)} points into money`}
          price={Math.floor(r.points / POINTS_STEP) * POINTS_STEP} onPress={() => void swap()} style={{ marginTop: 10 }} />
      )}

      <Gap h={28} />
      <Txt v="title" accessibilityRole="header">In and out</Txt>
      <Gap h={4} />
      <History list={r?.money ?? []} money />
    </Page>
  );
}

const s = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  chip: { backgroundColor: color.paper, borderWidth: 1, borderColor: color.line, borderRadius: radius.chip, paddingHorizontal: 18, height: 54, justifyContent: 'center', minWidth: '46%', flexGrow: 1, alignItems: 'center' },
  field: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: color.paper, borderWidth: 1, borderColor: color.line, borderRadius: radius.pill, paddingHorizontal: 18, height: 54 },
  input: { flex: 1, height: 54, fontFamily: font.semi, fontSize: 16, color: color.ink, minWidth: 0 },
  points: { marginTop: 24, backgroundColor: color.ink, borderRadius: radius.card, padding: 20, flexDirection: 'row', alignItems: 'center', gap: 12, overflow: 'hidden' },
});
