import { Tabs } from 'expo-router/js-tabs';

import { Bar } from '@/ui/bar';

export default function Layout() {
  return (
    <Tabs tabBar={(p) => <Bar {...p} />} screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" />
      <Tabs.Screen name="door" />
      <Tabs.Screen name="today" />
    </Tabs>
  );
}
