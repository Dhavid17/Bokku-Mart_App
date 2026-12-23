import { router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Field, Link } from '@bokku/shared/auth';
import { product } from '@bokku/shared/catalog';
import { done } from '@bokku/shared/feel';
import { Button, Txt } from '@bokku/shared/kit';
import { hasServer, switchMode } from '@bokku/shared/mode';
import { Pack } from '@bokku/shared/pack';
import { live } from '@bokku/shared/server';
import { color, gutter } from '@bokku/shared/theme';
import { allow, tell } from '@/lib/notices';
import { useApp } from '@/state/store';
import { maxWidth, usePage } from '@/ui/shelf';

export default function Welcome() {
  const { top, bottom } = useSafeAreaInsets();
  const page = usePage();
  const { greet, post } = useApp();
  const [name, setName] = useState('');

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

  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: color.yellow }}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ flexGrow: 1, paddingTop: top + 24, paddingBottom: Math.max(bottom, 12) + 8 }}>
        <View style={{ flex: 1, justifyContent: 'flex-end', minHeight: 150 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 6 }}>
            {['milkpowder', 'bread', 'oil1'].map((id) => {
              const p = product(id);
              return <Pack key={id} kind={p.kind} tone={p.tone} label={p.label} size={Math.min(page * 0.29, 150)} />;
            })}
          </View>
          <View style={{ height: 14, backgroundColor: color.blue, borderBottomWidth: 5, borderBottomColor: color.blueDeep }} />
        </View>
        <View style={{ width: '100%', maxWidth, alignSelf: 'center', paddingHorizontal: gutter, paddingTop: 28, gap: 18 }}>
          <Txt v="display" accessibilityRole="header">We tell you before the milk finishes</Txt>
          <Txt>Messages are for orders, things running low and a basket you left. Choose which ones any time.</Txt>
          <Field label="What should we call you?" value={name} onChangeText={setName} autoComplete="given-name" maxLength={40} returnKeyType="done" />
          <Button tone="ink" label="Start with messages on" onPress={() => start(true)} />
          <Button tone="yellow" label="Start without messages" onPress={() => start(false)} style={{ minHeight: 48 }} />
          {hasServer && !live && <Txt v="small" c={color.inkSoft}>This is the demo. Prices, stock and orders are samples and no money moves.</Txt>}
          {live && <Link label="Just looking? Try the demo" onPress={() => void switchMode('demo')} />}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
