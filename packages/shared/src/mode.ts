import { reloadAppAsync } from 'expo';
import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// One app holds both the real service and a demo on sample data. The choice is read once,
// before anything else loads, so every screen agrees on it. Changing it restarts the app.

export const url = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/+$/, '');

/** True when this build was given a server to talk to. */
export const hasServer = /^https:\/\/|^http:\/\/(127\.0\.0\.1|localhost):/.test(url);

const KEY = 'bokku.mode';

function read(): string | null {
  try {
    if (Platform.OS === 'web') return globalThis.localStorage?.getItem(KEY) ?? null;
    return SecureStore.getItem(KEY);
  } catch {
    return null;
  }
}

/** Sample data, no accounts, no network. Always on when the build has no server. */
export const demo = !hasServer || read() === 'demo';

/** Saves the choice and starts the app again in that mode. */
export async function switchMode(next: 'demo' | 'live'): Promise<void> {
  if (next === 'live' && !hasServer) return;
  try {
    if (Platform.OS === 'web') globalThis.localStorage?.setItem(KEY, next);
    else SecureStore.setItem(KEY, next);
  } catch {
    return;
  }
  await reloadAppAsync(next === 'demo' ? 'Opening the demo' : 'Leaving the demo');
}
