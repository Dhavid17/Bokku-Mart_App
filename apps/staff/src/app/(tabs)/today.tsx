import { useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { View } from 'react-native';

import { Field } from '@bokku/shared/auth';
import { product } from '@bokku/shared/catalog';
import { done } from '@bokku/shared/feel';
import { Button, Gap, Press, Price, Row, Txt } from '@bokku/shared/kit';
import { digits, plural } from '@bokku/shared/money';
import { Pack } from '@bokku/shared/pack';
import { ask, live, server } from '@bokku/shared/server';
import { store, stores } from '@bokku/shared/stores';
import { color } from '@bokku/shared/theme';
import { useStaff } from '@/lib/store';
import type { Role, Today } from '@/lib/types';
import { Frame } from '@/ui/frame';
import { SecondStep } from '@/ui/second-step';

const Fact = ({ words, n }: { words: string; n: string }) => (
  <Row style={{ minHeight: 52, justifyContent: 'space-between', borderBottomWidth: 2, borderBottomColor: color.line }}>
    <Txt style={{ flex: 1 }}>{words}</Txt><Txt v="title" style={{ fontVariant: ['tabular-nums'] }}>{n}</Txt>
  </Row>
);

export default function TodayTab() {
  const { today, stock, say, storeId } = useStaff();
  const [t, setT] = useState<Today | null>(null);
  const [state, setState] = useState<'loading' | 'code' | 'no' | 'ok'>('loading');
  const [mail, setMail] = useState('');
  const [role, setRole] = useState<Role>('packer');

  const load = useCallback(async () => {
    try {
      if (server) {
        const { data: me } = await server.from('staff').select('role').maybeSingle();
        if (me?.role !== 'manager') { setState('no'); return; }
        const { data } = await server.auth.mfa.getAuthenticatorAssuranceLevel();
        if (data?.currentLevel !== 'aal2') { setState('code'); return; }
      }
      setT(await today());
      setState('ok');
    } catch (e) { say(e instanceof Error ? e.message : 'Try again.'); }
  }, []);
  useFocusEffect(useCallback(() => { void load(); }, [load]));

  const act = async (f: () => Promise<unknown>, text: string) => {
    try { await f(); done(); say(text); await load(); } catch (e) { say(e instanceof Error ? e.message : 'Try again.'); }
  };

  return (
    <Frame title="Today" note={store(storeId).name}>
      {state === 'code' && <SecondStep onDone={load} />}
      {state === 'no' && <Txt style={{ paddingTop: 20 }}>Sales and team tools are for managers.</Txt>}
      {state === 'ok' && t && (
        <>
          <Gap h={14} />
          <Price n={t.sales} size={68} />
          <Txt v="strong">from {plural(t.orders, 'app order')}</Txt>
          <Gap h={14} />
          <Fact words="Minutes from paid to packed" n={t.packMinutes === null ? 'None yet' : digits(t.packMinutes)} />
          <Fact words="Passes checked at the door" n={digits(t.passes)} />
          <Fact words="Passes stopped" n={digits(t.stopped)} />

          <Gap h={28} />
          <Txt v="title" accessibilityRole="header">{t.finished.length ? 'Finished on the shelf' : 'No gaps on the shelf'}</Txt>
          {t.finished.map((id) => {
            const p = product(id);
            return (
              <Row key={id} style={{ minHeight: 68, gap: 12 }}>
                <Pack kind={p.kind} tone={p.tone} label={p.label} size={50} middle />
                <View style={{ flex: 1 }}><Txt v="strong">{p.name}</Txt><Txt v="small" c={color.inkSoft}>{p.size}</Txt></View>
                <Button tone="quiet" label="It is back" style={{ minHeight: 46, paddingHorizontal: 16 }} onPress={() => act(() => stock(id, false), 'Shoppers who asked will be told')} />
              </Row>
            );
          })}

          {t.returns.length > 0 && <><Gap h={28} /><Txt v="title" accessibilityRole="header">Returns to accept</Txt></>}
          {t.returns.map((r) => (
            <Row key={r.id} style={{ minHeight: 68, gap: 12 }}>
              <View style={{ flex: 1 }}><Txt v="strong">{r.qty} {product(r.product).name}</Txt><Txt v="small" c={color.inkSoft}>{r.reason[0].toUpperCase() + r.reason.slice(1)}</Txt></View>
              <Button tone="quiet" label="Give money back" style={{ minHeight: 46, paddingHorizontal: 16 }}
                onPress={() => (live ? act(() => ask('manager_refund', { p_return: r.id }), 'Return accepted') : (setT({ ...t, returns: [] }), say('Return accepted')))} />
            </Row>
          ))}

          {live && (
            <View style={{ gap: 14, marginTop: 28 }}>
              <Txt v="title" accessibilityRole="header">Add someone to the team</Txt>
              <Field label="Their account email" value={mail} onChangeText={setMail} autoCapitalize="none" keyboardType="email-address" maxLength={254} />
              <Row style={{ gap: 8 }}>
                {(['packer', 'door', 'manager'] as const).map((r) => (
                  <Press key={r} accessibilityRole="radio" aria-checked={role === r} onPress={() => setRole(r)} style={{ flex: 1, minHeight: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: role === r ? color.ink : color.wall }}>
                    <Txt v="strong" c={role === r ? color.paper : color.ink}>{r[0].toUpperCase() + r.slice(1)}</Txt>
                  </Press>
                ))}
              </Row>
              <Button label="Save" disabled={!mail.includes('@')} onPress={() => act(() => ask('manager_set_staff', { p_email: mail, p_role: role, p_active: true }), 'Team updated')} />
              <Button tone="quiet" label="Remove from the team" disabled={!mail.includes('@')} onPress={() => act(() => ask('manager_set_staff', { p_email: mail, p_role: role, p_active: false }), 'They can no longer open this app')} />
            </View>
          )}
        </>
      )}
      {!live && (
        <View style={{ marginTop: 28 }}>
          <Txt v="title" accessibilityRole="header">This phone works at</Txt>
          <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
            {stores.map((x) => (
              <Press key={x.id} accessibilityRole="radio" aria-checked={x.id === storeId} accessibilityState={{ checked: x.id === storeId }} onPress={() => { useStaff.setState({ storeId: x.id }); done(); }}
                style={{ minHeight: 46, justifyContent: 'center', paddingHorizontal: 14, borderRadius: 12, backgroundColor: x.id === storeId ? color.ink : color.wall }}>
                <Txt v="strong" c={x.id === storeId ? color.paper : color.ink}>{x.name}</Txt>
              </Press>
            ))}
          </View>
        </View>
      )}
      {live && <><Gap h={30} /><Button tone="quiet" label="Sign out" onPress={() => void server?.auth.signOut()} /></>}
    </Frame>
  );
}
