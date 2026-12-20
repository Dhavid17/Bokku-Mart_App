import Constants from 'expo-constants';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { ask, live } from '@bokku/shared/server';

const on = Platform.OS !== 'web';
if (on) {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: true, shouldSetBadge: false }),
  });
}

/** True once the app has an Expo project, which phones need before a server can reach them. */
export const canPush = () => !!Constants.expoConfig?.extra?.eas?.projectId;

export async function allowAlerts(): Promise<boolean> {
  if (!on) return false;
  if (Platform.OS === 'android') await Notifications.setNotificationChannelAsync('orders', { name: 'New orders', importance: Notifications.AndroidImportance.HIGH });
  const now = await Notifications.getPermissionsAsync();
  const ok = now.granted || (await Notifications.requestPermissionsAsync()).granted;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  if (ok && live && projectId) {
    try {
      const { data } = await Notifications.getExpoPushTokenAsync({ projectId });
      await ask('save_push_token', { p_token: data, p_app: 'staff' });
    } catch { /* Tried again the next time the app opens. */ }
  }
  return ok;
}

export async function alertNow(title: string, body: string): Promise<void> {
  if (!on || !(await Notifications.getPermissionsAsync()).granted) return;
  await Notifications.scheduleNotificationAsync({ content: { title, body }, trigger: Platform.OS === 'android' ? { channelId: 'orders' } : null });
}
