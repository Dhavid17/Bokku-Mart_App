import { Redirect, router, usePathname } from 'expo-router';
import { Tabs } from 'expo-router/js-tabs';
import { View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';

import { markSwipe, tick } from '@bokku/shared/feel';
import { useApp, useUi } from '@/state/store';
import { Panel } from '@/ui/panel';
import { Search } from '@/ui/search';
import { TabBar } from '@/ui/tabbar';

const order = ['/', '/refill', '/scan', '/basket'] as const;

export default function TabsLayout() {
  const path = usePathname();
  const { searching, panel, open } = useUi();

  const greeted = useApp((s) => s.greeted);

  const turn = (dx: number, vx: number) => {
    if (Math.abs(dx) < 70 && Math.abs(vx) < 600) return;
    const i = order.indexOf(path as (typeof order)[number]);
    if (i < 0) return;
    const next = i + (dx < 0 ? 1 : -1);
    if (next < 0) open({ panel: true });
    else if (next < order.length) { tick(); router.navigate(order[next]); }
  };

  // Swipe the page left or right to change tab. Past the first tab it pulls the store panel over.
  const swipe = Gesture.Pan()
    .runOnJS(true)
    .enabled(!searching && !panel)
    .activeOffsetX([-28, 28])
    .failOffsetY([-14, 14])
    .onStart(markSwipe)
    .onEnd((e) => { markSwipe(); turn(e.translationX, e.velocityX); });

  if (!greeted) return <Redirect href="/welcome" />;
  return (
    <View style={{ flex: 1 }}>
      <GestureDetector gesture={swipe} touchAction="pan-y">
        <View style={{ flex: 1 }} collapsable={false}>
          <Tabs tabBar={(p) => <TabBar {...p} />} screenOptions={{ headerShown: false, animation: 'shift' }}>
            <Tabs.Screen name="index" />
            <Tabs.Screen name="refill" />
            <Tabs.Screen name="scan" />
            <Tabs.Screen name="basket" />
          </Tabs>
        </View>
      </GestureDetector>
      {searching && <Search />}
      {panel && <Panel />}
    </View>
  );
}
