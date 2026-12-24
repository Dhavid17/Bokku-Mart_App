import { useState, useSyncExternalStore } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { Button, Press, Txt } from './kit';
import { switchMode } from './mode';
import { account, type Session } from './server';
import { color, font } from './theme';

export function useSession(): { session: Session | null; ready: boolean } {
  const session = useSyncExternalStore(account.watch, account.now, () => null);
  const ready = useSyncExternalStore(account.watch, account.ready, () => false);
  return { session, ready };
}

export function Field({ label, style, ...p }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Txt v="small" c={color.inkSoft}>{label}</Txt>
      <TextInput accessibilityLabel={label} placeholderTextColor={color.inkSoft} {...p} style={[st.input, style]} />
    </View>
  );
}

type Step = 'in' | 'up' | 'confirm' | 'forgot' | 'reset';
const heads: Record<Step, string> = {
  in: 'Sign in', up: 'Make an account', confirm: 'Check your email', forgot: 'Get back in', reset: 'Choose a new password',
};

export function SignIn({ canJoin = true, note }: { canJoin?: boolean; note?: string }) {
  const [step, setStep] = useState<Step>('in');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState('');
  const to = (s: Step) => { setStep(s); setProblem(''); setCode(''); };

  const go = async () => {
    const mail = email.trim().toLowerCase();
    setProblem('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { setProblem('Type your full email address.'); return; }
    if ((step === 'up' || step === 'reset') && !(password.length >= 10 && /[a-z]/i.test(password) && /\d/.test(password))) {
      setProblem('Use 10 or more characters with letters and numbers.');
      return;
    }
    setBusy(true);
    try {
      if (step === 'in') {
        if ((await account.signIn(mail, password)).confirm) to('confirm');
      } else if (step === 'up') {
        await account.join(name.trim().slice(0, 60), mail, password);
        to('confirm');
      } else if (step === 'confirm') {
        if (!(await account.confirm(mail, code)).signedIn && !(await account.signIn(mail, password)).signedIn) to('in');
      } else if (step === 'forgot') {
        await account.forgot(mail);
        setPassword('');
        to('reset');
      } else if (!(await account.reset(mail, code, password)).signedIn) to('in');
    } catch (e) {
      setProblem(e instanceof Error ? e.message : 'Try again.');
    } finally {
      setBusy(false);
    }
  };

  const again = async () => {
    setBusy(true);
    setProblem('');
    try {
      await (step === 'confirm' ? account.resend : account.forgot)(email.trim().toLowerCase());
      setCode('');
      setProblem('A new code is on its way. Use the newest one.');
    } catch (e) { setProblem(e instanceof Error ? e.message : 'Try again.'); } finally { setBusy(false); }
  };

  const needsCode = step === 'confirm' || step === 'reset';
  return (
    <View style={{ gap: 16 }}>
      <Txt v="display" accessibilityRole="header">{heads[step]}</Txt>
      {!!note && step === 'in' && <Txt>{note}</Txt>}
      {needsCode && <Txt>If {email.trim().toLowerCase()} can be used here, a 6 digit code is on its way. It works for 5 minutes. Look in spam too.</Txt>}
      {step === 'up' && <Field label="First name" value={name} onChangeText={setName} autoComplete="given-name" textContentType="givenName" maxLength={60} />}
      {!needsCode && <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" autoCorrect={false} keyboardType="email-address" autoComplete="email" textContentType="emailAddress" maxLength={254} />}
      {needsCode && <Field label="6 digit code" value={code} onChangeText={(t) => setCode(t.replace(/\D/g, '').slice(0, 6))} keyboardType="number-pad" autoComplete="one-time-code" textContentType="oneTimeCode" />}
      {step !== 'confirm' && step !== 'forgot' && (
        <Field label={step === 'in' ? 'Password' : 'New password, 10 or more characters'} value={password} onChangeText={setPassword} secureTextEntry autoCapitalize="none" autoCorrect={false}
          autoComplete={step === 'in' ? 'current-password' : 'new-password'} textContentType={step === 'in' ? 'password' : 'newPassword'} maxLength={72} onSubmitEditing={go} />
      )}
      {!!problem && <Txt v="small" c={color.red} accessibilityLiveRegion="polite">{problem}</Txt>}
      <Button label={{ in: 'Sign in', up: 'Make my account', confirm: 'Confirm email', forgot: 'Send me a code', reset: 'Save and sign in' }[step]} disabled={busy} onPress={go} />
      <View style={{ gap: 4 }}>
        {step === 'in' && canJoin && <Link label="Make an account" onPress={() => to('up')} />}
        {step === 'in' && <Link label="I forgot my password" onPress={() => to('forgot')} />}
        {needsCode && <Link label="Send a new code" onPress={() => void (busy || again())} />}
        {step !== 'in' && <Link label="Back to sign in" onPress={() => to('in')} />}
        {step === 'in' && <Link label="Try the demo with sample data" onPress={() => void switchMode('demo')} />}
      </View>
    </View>
  );
}

export const Link = ({ label, onPress }: { label: string; onPress: () => void }) => (
  <Press dip={0.98} onPress={onPress} style={{ minHeight: 44, justifyContent: 'center' }}>
    <Txt v="strong" style={{ textDecorationLine: 'underline' }}>{label}</Txt>
  </Press>
);

const st = StyleSheet.create({
  input: { minHeight: 54, borderRadius: 18, backgroundColor: color.paper, borderWidth: 1.5, borderColor: color.line, paddingHorizontal: 18, fontFamily: font.medium, fontSize: 16, color: color.ink },
});
