import type { Session } from '@supabase/supabase-js';
import { useEffect, useState } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { Button, Press, Txt } from './kit';
import { server } from './server';
import { color, font } from './theme';

export function useSession(): { session: Session | null; ready: boolean } {
  const [s, set] = useState<{ session: Session | null; ready: boolean }>({ session: null, ready: !server });
  useEffect(() => {
    if (!server) return;
    void server.auth.getSession().then(({ data }) => set({ session: data.session, ready: true }));
    const { data } = server.auth.onAuthStateChange((_, session) => set({ session, ready: true }));
    return () => data.subscription.unsubscribe();
  }, []);
  return s;
}

export function Field({ label, style, ...p }: TextInputProps & { label: string }) {
  return (
    <View style={{ gap: 6 }}>
      <Txt v="small">{label}</Txt>
      <TextInput accessibilityLabel={label} placeholderTextColor={color.inkSoft} {...p} style={[st.input, style]} />
    </View>
  );
}

type Step = 'in' | 'up' | 'confirm' | 'forgot' | 'reset';
const heads: Record<Step, string> = {
  in: 'Sign in', up: 'Make an account', confirm: 'Check your email', forgot: 'Get back in', reset: 'Choose a new password',
};

// The same words for a wrong email and a wrong password, so nobody can fish for who has an account.
const plain = (m: string) =>
  /rate|too many|seconds/i.test(m) ? 'Too many tries. Wait a minute and try again.'
    : /password.*(weak|short|least|contain|leaked|pwned)/i.test(m) ? 'Choose a stronger password: 10 or more characters with letters and numbers.'
      : 'That did not work. Check what you typed and try again.';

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
    if (!server) return;
    const mail = email.trim().toLowerCase();
    setProblem('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(mail)) { setProblem('Type your full email address.'); return; }
    if ((step === 'up' || step === 'reset') && !(password.length >= 10 && /[a-z]/i.test(password) && /\d/.test(password))) {
      setProblem('Use 10 or more characters with letters and numbers.');
      return;
    }
    setBusy(true);
    try {
      const a = server.auth;
      if (step === 'in') {
        const { error } = await a.signInWithPassword({ email: mail, password });
        if (error?.code === 'email_not_confirmed') { await a.resend({ type: 'signup', email: mail }); to('confirm'); return; }
        if (error) throw error;
      } else if (step === 'up') {
        const { error } = await a.signUp({ email: mail, password, options: { data: { name: name.trim().slice(0, 60) } } });
        if (error) throw error;
        to('confirm');
      } else if (step === 'confirm') {
        const { error } = await a.verifyOtp({ email: mail, token: code, type: 'signup' });
        if (error) throw error;
      } else if (step === 'forgot') {
        const { error } = await a.resetPasswordForEmail(mail);
        if (error) throw error;
        setPassword('');
        to('reset');
      } else {
        const { error } = await a.verifyOtp({ email: mail, token: code, type: 'recovery' });
        if (error) throw error;
        const { error: e2 } = await a.updateUser({ password });
        if (e2) throw e2;
      }
    } catch (e) {
      setProblem(plain(e instanceof Error ? e.message : ''));
    } finally {
      setBusy(false);
    }
  };

  const needsCode = step === 'confirm' || step === 'reset';
  return (
    <View style={{ gap: 16 }}>
      <Txt v="display" accessibilityRole="header">{heads[step]}</Txt>
      {!!note && step === 'in' && <Txt>{note}</Txt>}
      {needsCode && <Txt>If {email.trim().toLowerCase()} can be used here, a 6 digit code is on its way. It works for 30 minutes.</Txt>}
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
        {step !== 'in' && <Link label="Back to sign in" onPress={() => to('in')} />}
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
  input: { minHeight: 54, borderRadius: 14, backgroundColor: color.paper, borderWidth: 2, borderColor: color.line, paddingHorizontal: 16, fontFamily: font.semi, fontSize: 17, color: color.ink },
});
