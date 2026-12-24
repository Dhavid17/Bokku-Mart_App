import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { LinearTransition } from 'react-native-reanimated';

import { aisles, maybeProduct, product, productByBarcode } from '@bokku/shared/catalog';
import { done, thud, tick } from '@bokku/shared/feel';
import { Button, Gap, Glyph, IconButton, Press, Price, Stepper, Txt } from '@bokku/shared/kit';
import { naira, plural } from '@bokku/shared/money';
import { Pack } from '@bokku/shared/pack';
import { live } from '@bokku/shared/server';
import { color } from '@bokku/shared/theme';
import { closest, moneyBack, walk } from '@/lib/rules';
import { useStaff } from '@/lib/store';
import type { Line } from '@/lib/types';
import { Frame } from '@/ui/frame';
import { Lens } from '@/ui/lens';

const aisleName = (id: string) => aisles.find((a) => a.id === product(id).aisle)!.name;

export default function Order() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const job = useStaff((s) => s.jobs.find((j) => j.id === id));
  const { start, line, ready, say, finished } = useStaff();
  const [open, setOpen] = useState<string | null>(null);
  const [scan, setScan] = useState(false);
  const [bags, setBags] = useState(1);
  const [busy, setBusy] = useState(false);
  const learned = useStaff((s) => s.learned);
  const [newCode, setNewCode] = useState('');
  const back = <IconButton name="back" label="Back" bg={color.paper} onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={{ marginBottom: 8 }} />;

  if (!job) return <Frame title="This order has left" left={back}><Gap h={12} /><Button label="Back to orders" onPress={() => router.replace('/')} /></Frame>;

  const run = async (f: () => Promise<unknown>) => {
    setBusy(true);
    try { await f(); } catch (e) { thud(); say(e instanceof Error ? e.message : 'Try again.'); } finally { setBusy(false); }
  };
  const put = (l: Line, state: Line['state'], swap?: string) => run(async () => { tick(); setOpen(null); await line(job.id, l.id, state, swap); });

  const packing = job.status === 'packing' && job.mine;
  const lines = walk(job.lines);
  const left = lines.filter((l) => l.state === 'waiting').length;
  const money = moneyBack(job.lines);

  const onCode = (code: string) => {
    const p = productByBarcode(code) ?? maybeProduct(learned[code] ?? '');
    if (!p && !live) { thud(); setNewCode(code); return; }
    const l = p && job.lines.find((x) => x.id === p.id);
    if (!l) { thud(); say(p ? `${p.name} is not on this order` : 'We do not know that barcode'); return; }
    if (l.state !== 'waiting') { say(`${p.name} is already in`); return; }
    done();
    void put(l, 'packed');
    say(l.qty > 1 ? `Take ${l.qty} of ${p.short}` : `${p.name} is in`);
  };

  const dock = job.status === 'paid' ? (
    <Button label="Start packing" disabled={busy} onPress={() => run(async () => { done(); if (!(await start(job.id))) say('Someone else just started this one'); })} />
  ) : packing && left > 0 ? (
    <Button tone={scan ? 'quiet' : 'blue'} label={scan ? 'Close the scanner' : 'Scan items'} onPress={() => setScan(!scan)} />
  ) : packing ? (
    <View style={{ gap: 10 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
        <Txt v="strong">How many bags?</Txt>
        <Stepper qty={bags} name="bags" words={String(bags)} onChange={(n) => setBags(Math.min(30, Math.max(1, n)))} />
      </View>
      <Button label={`Tell ${job.who || 'them'} it is ready`} disabled={busy} onPress={() => run(async () => {
        const got = await ready(job.id, bags);
        done();
        say(got ? `${job.who} was told. ${naira(got)} goes back to them` : `${job.who} was told`);
        router.back();
      })} />
    </View>
  ) : undefined;

  return (
    <Frame title={`${job.who || 'Shopper'}, ${plural(job.lines.reduce((s, l) => s + l.qty, 0), 'item')}`} left={back} dock={dock}
      note={job.status === 'ready' ? 'Ready. Check the pass at the door before you hand it over.' : job.ifMissing === 'swap' ? 'If something is finished, swap it for something close.' : 'If something is finished, leave it out.'}>
      {!!newCode && packing && (
        <View style={[st.box, { marginTop: 14, backgroundColor: color.yellowSoft }]}>
          <Txt v="head">New barcode. Which one is it?</Txt>
          {lines.filter((l) => l.state === 'waiting').slice(0, 6).map((l) => (
            <Press key={l.id} style={st.swap} accessibilityLabel={`It is ${product(l.id).name}`} onPress={() => { useStaff.setState((s) => ({ learned: { ...s.learned, [newCode]: l.id } })); setNewCode(''); done(); void put(l, 'packed'); }}>
              <Pack kind={product(l.id).kind} tone={product(l.id).tone} label={product(l.id).label} size={40} middle />
              <Txt v="strong" style={{ flex: 1 }}>{product(l.id).name}, {product(l.id).size}</Txt>
            </Press>
          ))}
          <Button tone="quiet" label="None of these" onPress={() => setNewCode('')} />
        </View>
      )}
      {scan && packing && left > 0 && !newCode && (
        <View style={{ height: 230, marginTop: 14, borderRadius: 14, overflow: 'hidden', backgroundColor: color.ink }}>
          <Lens types={['ean13', 'ean8', 'upc_a', 'upc_e', 'code128']} why="Scan each item so nothing is missed" onCode={onCode} />
        </View>
      )}
      {lines.map((l, i) => {
        const p = product(l.id);
        const head = l.state === 'waiting' ? aisleName(l.id) : 'Done';
        const before = i ? (lines[i - 1].state === 'waiting' ? aisleName(lines[i - 1].id) : 'Done') : '';
        const show = l.state === 'swapped' && l.swap ? product(l.swap) : p;
        return (
          <Animated.View key={l.id} layout={LinearTransition.duration(200)}>
            {head !== before && <Txt v="head" accessibilityRole="header" style={{ marginTop: 22, marginBottom: 4 }}>{head}</Txt>}
            <View style={st.line}>
              <Pack kind={show.kind} tone={show.tone} label={show.label} size={62} middle />
              <View style={{ flex: 1 }}>
                <Txt v="head">{l.qty} {show.name}</Txt>
                <Txt v="small" c={color.inkSoft}>
                  {l.state === 'swapped' ? `In place of ${p.name}, ${p.size}` : l.state === 'missing' ? `Left out, ${naira(p.price * l.qty)} back` : finished.includes(p.id) && l.state === 'waiting' ? `${p.size}, marked finished` : p.size}
                </Txt>
              </View>
              {packing && (
                <Press dip={0.9} accessibilityRole="checkbox" aria-checked={l.state !== 'waiting'} accessibilityState={{ checked: l.state !== 'waiting' }} accessibilityLabel={`${p.name} packed`} hitSlop={8}
                  onPress={() => put(l, l.state === 'waiting' ? 'packed' : 'waiting')}
                  style={[st.tick, l.state !== 'waiting' && { backgroundColor: color.blue, borderColor: color.blue }]}>
                  {l.state !== 'waiting' && <Glyph name="check" c={color.paper} size={26} w={3} />}
                </Press>
              )}
            </View>
            {packing && l.state === 'waiting' && (
              open === l.id ? (
                <View style={st.box}>
                  <Txt v="strong">{job.ifMissing === 'swap' ? 'Nothing on the shelf? Give them' : `Nothing on the shelf? ${job.who} asked for the money back.`}</Txt>
                  {job.ifMissing === 'swap' && closest(p).filter((o) => !finished.includes(o.id)).map((o) => (
                    <Press key={o.id} onPress={() => put(l, 'swapped', o.id)} style={st.swap} accessibilityLabel={`Swap for ${o.name}, ${o.size}`}>
                      <Pack kind={o.kind} tone={o.tone} label={o.label} size={44} middle />
                      <Txt v="strong" style={{ flex: 1 }}>{o.name}, {o.size}</Txt>
                      <Price n={o.price} size={22} />
                    </Press>
                  ))}
                  <Button tone="ink" label="Leave it out" onPress={() => put(l, 'missing')} />
                </View>
              ) : (
                <Press dip={0.99} onPress={() => { tick(); setOpen(l.id); }} style={{ minHeight: 40, marginLeft: 76, justifyContent: 'center', alignSelf: 'flex-start' }}>
                  <Txt v="strong" c={color.blue}>It is finished</Txt>
                </Press>
              )
            )}
          </Animated.View>
        );
      })}
      {money > 0 && <Txt v="strong" style={{ marginTop: 18 }}>{job.who} gets {naira(money)} back.</Txt>}
    </Frame>
  );
}

const st = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 76 },
  tick: { width: 44, height: 44, borderRadius: 22, borderWidth: 2, borderColor: '#CBD0E2', alignItems: 'center', justifyContent: 'center' },
  box: { backgroundColor: color.paper, borderRadius: 18, padding: 14, gap: 10, marginBottom: 8, borderWidth: 1, borderColor: color.line },
  swap: { flexDirection: 'row', alignItems: 'center', gap: 10, backgroundColor: color.wall, borderRadius: 14, paddingHorizontal: 10, minHeight: 58 },
});
