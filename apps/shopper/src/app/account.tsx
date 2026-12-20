import { Redirect, router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';

import { Link, SignIn, useSession } from '@bokku/shared/auth';
import { Button, Gap, Txt } from '@bokku/shared/kit';
import { ask, live } from '@bokku/shared/server';
import { color } from '@bokku/shared/theme';
import { signOut } from '@/lib/sync';
import { useApp } from '@/state/store';
import { Page } from '@/ui/page';

export default function Account() {
  const { session, ready } = useSession();
  const say = useApp((s) => s.say);
  const [sure, setSure] = useState(false);
  // Someone sent here from the basket goes straight back to it once they are in.
  const guest = useRef(false);
  useEffect(() => {
    if (!ready) return;
    if (!session) guest.current = true;
    else if (guest.current) { guest.current = false; say('You are signed in'); if (router.canGoBack()) router.back(); }
  }, [ready, session]);
  if (!live) return <Redirect href="/" />;
  if (!ready) return null;
  if (!session) return <Page><SignIn note="You can look around without an account. You need one to pay and to get your pass." /></Page>;
  return (
    <Page title="Account" note={session.user.email}>
      <Button tone="quiet" label="Sign out" onPress={() => void signOut()} />
      <Gap h={30} />
      <Txt v="title">Delete my account</Txt>
      <Txt style={{ marginTop: 4, marginBottom: 12 }}>Your name, email, basket and messages are removed for good. Past sales stay in the store's books without your name.</Txt>
      {sure ? (
        <>
          <Button tone="ink" label="Yes, delete it for good" onPress={async () => {
            try { await ask('delete_my_account'); await signOut(); say('Your account is deleted'); } catch (e) { say(e instanceof Error ? e.message : 'Try again.'); }
          }} />
          <Link label="Keep my account" onPress={() => setSure(false)} />
        </>
      ) : <Txt v="strong" c={color.red} accessibilityRole="button" onPress={() => setSure(true)} style={{ paddingVertical: 12, textDecorationLine: 'underline' }}>Delete my account</Txt>}
    </Page>
  );
}
