import { useEffect, useState } from 'react';
import { View } from 'react-native';

import { tick } from '@bokku/shared/feel';
import { Gap, Press, Rule, Toggle, Txt } from '@bokku/shared/kit';
import { account, ask, live } from '@bokku/shared/server';
import { color } from '@bokku/shared/theme';
import { go } from '@/lib/go';
import { allow, safeUrl, tell } from '@/lib/notices';
import type { Kind, Notice } from '@/lib/plan';
import type { News } from '@/lib/sync';
import { useApp } from '@/state/store';
import { Page } from '@/ui/page';

const when = (t: number) => {
  const m = Math.round((Date.now() - t) / 60_000);
  if (m < 1) return 'Just now';
  if (m < 60) return `${m} min ago`;
  if (m < 1440) return `${Math.round(m / 60)} hr ago`;
  return new Date(t).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
};

const kinds: [Kind, string, string][] = [
  ['orders', 'Orders and passes', 'Packing, ready to collect, pass about to end.'],
  ['refills', 'Things running low', 'One message at 6pm the evening before.'],
  ['offers', 'Baskets, prices and spending', 'A basket you left, prices you asked about, your week in naira.'],
];

const examples: [string, Omit<Notice, 'id' | 'at'>][] = [
  ['Left basket', { kind: 'offers', url: '/basket', title: 'You left something in your basket', body: 'Bread, eggs and 1 more for ₦14,800. Finish in one tap.' }],
  ['Running low', { kind: 'refills', url: '/refill', title: 'Milk should finish tomorrow', body: 'Refill for about ₦4,300.' }],
  ['Order ready', { kind: 'orders', url: '/messages', title: 'Your shopping is ready', body: '2 bags waiting for you.' }],
  ['Price drop', { kind: 'offers', url: '/product/rice5', title: 'Long grain rice is now ₦8,400', body: 'You asked us to tell you at this price.' }],
];

type Row = { id: string; title: string; body: string; url: string; at: number; read: boolean };

export default function Messages() {
  const { inbox, readAll, wants, want, say, post } = useApp();
  const [remote, setRemote] = useState<Row[]>([]);
  // Keeps the new ones marked while the page is open.
  const [fresh] = useState(() => new Set(inbox.filter((m) => !m.read).map((m) => m.id)));

  useEffect(() => {
    readAll();
    if (!live) return;
    void (async () => {
      if (!(await account.signedIn())) return;
      const rows = await ask<News[]>('my_messages', { p_read: true }).catch(() => []);
      setRemote(rows.map((r) => ({ ...r, id: `s${r.id}` })));
    })();
  }, []);

  const change = async (k: Kind, v: boolean) => {
    if (v && !(await allow())) { say('Messages are off for this app. Turn them on in your phone settings.'); }
    want({ [k]: v });
    if (live && k === 'offers' && (await account.signedIn())) await ask('say_offers', { p_on: v }).catch(() => say('That was not saved. Check your network.'));
  };

  const list: Row[] = [...remote, ...inbox].sort((a, b) => b.at - a.at);
  return (
    <Page title="Messages">
      {!list.length && <Txt c={color.inkSoft}>Nothing yet. Order updates and reminders will show here.</Txt>}
      {list.map((m) => {
        const isNew = m.id.startsWith('s') ? !m.read : fresh.has(m.id);
        return (
          <Press key={m.id} dip={0.99} onPress={() => { const u = safeUrl(m.url); tick(); if (u && u !== '/messages') go(u); }}
            style={{ paddingHorizontal: 14, paddingVertical: 14, borderRadius: 18, marginBottom: 8, backgroundColor: isNew ? color.yellowSoft : color.paper }}>
            <Txt v="strong">{m.title}</Txt>
            <Txt style={{ marginTop: 2 }}>{m.body}</Txt>
            <Txt v="small" c={isNew ? color.ink : color.inkSoft} style={{ marginTop: 4 }}>{when(m.at)}</Txt>
          </Press>
        );
      })}
      <Gap h={26} />
      <Txt v="title" accessibilityRole="header">What we may send</Txt>
      {kinds.map(([k, title, note], i) => (
        <View key={k}>
          {i > 0 && <Rule />}
          <Toggle title={title} note={note} on={wants[k]} onChange={(v) => change(k, v)} />
        </View>
      ))}
      <Txt v="small" c={color.inkSoft} style={{ marginTop: 8 }}>Nothing is sent between 9pm and 8.30am unless it is about your order.</Txt>
      {!live && (
        <>
          <Gap h={28} />
          <Txt v="title" accessibilityRole="header">Show one now</Txt>
          <Txt style={{ marginTop: 4, marginBottom: 12 }}>For your pitch, so nobody has to wait an hour. It arrives on this phone straight away.</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {examples.map(([label, n]) => (
              <Press key={label} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 18, borderRadius: 999, backgroundColor: color.paper, borderWidth: 1, borderColor: color.line }}
                onPress={async () => {
                  tick();
                  const ok = await allow();
                  post(n);
                  if (ok) await tell(n); else say('Added to this list. Turn on notifications in phone settings to see it arrive.');
                }}>
                <Txt v="strong">{label}</Txt>
              </Press>
            ))}
          </View>
        </>
      )}
    </Page>
  );
}
