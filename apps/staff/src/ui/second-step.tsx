import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Field } from '@bokku/shared/auth';
import { Button, Txt } from '@bokku/shared/kit';
import { Qr } from '@bokku/shared/qr';
import { account, second } from '@bokku/shared/server';
import { color } from '@bokku/shared/theme';

/** Managers prove themselves twice: password, then a code from an authenticator app. */
export function SecondStep({ onDone }: { onDone: () => void }) {
  const [secret, setSecret] = useState('');
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState('');

  useEffect(() => {
    second.begin().then((r) => setSecret(r.secret ?? ''), (e) => setProblem(e instanceof Error ? e.message : 'Try again.'));
  }, []);

  const go = async () => {
    try { await second.check(code); onDone(); } catch (e) { setProblem(e instanceof Error ? e.message : 'Try again.'); setCode(''); }
  };
  const uri = `otpauth://totp/${encodeURIComponent(`Bokku staff:${account.now()?.user.email ?? ''}`)}?secret=${secret}&issuer=Bokku%20staff`;

  return (
    <View style={{ gap: 16, paddingTop: 20 }}>
      <Txt v="title">Manager check</Txt>
      {secret ? (
        <>
          <Txt>Scan this with an authenticator app, or type the key into it. You do this once.</Txt>
          <View style={{ alignItems: 'center' }}><Qr value={uri} size={210} /></View>
          <Txt v="strong" selectable>{secret}</Txt>
        </>
      ) : <Txt>Type the code from your authenticator app.</Txt>}
      <Field label="6 digit code" value={code} onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" autoComplete="one-time-code" />
      {!!problem && <Txt v="small" c={color.red}>{problem}</Txt>}
      <Button label="Open manager tools" disabled={code.length !== 6} onPress={go} />
    </View>
  );
}
