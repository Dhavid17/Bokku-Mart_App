import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { Field } from '@bokku/shared/auth';
import { Button, Txt } from '@bokku/shared/kit';
import { Qr } from '@bokku/shared/qr';
import { server } from '@bokku/shared/server';
import { color } from '@bokku/shared/theme';

/** Managers prove themselves twice: password, then a code from an authenticator app. */
export function SecondStep({ onDone }: { onDone: () => void }) {
  const [factor, setFactor] = useState<{ id: string; uri?: string; secret?: string } | null>(null);
  const [code, setCode] = useState('');
  const [problem, setProblem] = useState('');

  useEffect(() => {
    void (async () => {
      if (!server) return;
      const { data } = await server.auth.mfa.listFactors();
      const ready = data?.totp[0];
      if (ready) { setFactor({ id: ready.id }); return; }
      // Clear any half finished setup, then start a new one.
      for (const f of data?.all ?? []) if (f.status === 'unverified') await server.auth.mfa.unenroll({ factorId: f.id });
      const { data: made, error } = await server.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Manager phone' });
      if (error || !made) { setProblem('Setup did not start. Sign out and in again.'); return; }
      setFactor({ id: made.id, uri: made.totp.uri, secret: made.totp.secret });
    })();
  }, []);

  const go = async () => {
    if (!server || !factor) return;
    const { error } = await server.auth.mfa.challengeAndVerify({ factorId: factor.id, code });
    if (error) { setProblem('That code did not work. Use the newest one.'); setCode(''); return; }
    onDone();
  };

  return (
    <View style={{ gap: 16, paddingTop: 20 }}>
      <Txt v="title">Manager check</Txt>
      {factor?.uri ? (
        <>
          <Txt>Scan this with an authenticator app, or type the key into it. You do this once.</Txt>
          <View style={{ alignItems: 'center' }}><Qr value={factor.uri} size={210} /></View>
          <Txt v="strong" selectable>{factor.secret}</Txt>
        </>
      ) : <Txt>Type the code from your authenticator app.</Txt>}
      <Field label="6 digit code" value={code} onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" autoComplete="one-time-code" />
      {!!problem && <Txt v="small" c={color.red}>{problem}</Txt>}
      <Button label="Open manager tools" disabled={code.length !== 6} onPress={go} />
    </View>
  );
}
