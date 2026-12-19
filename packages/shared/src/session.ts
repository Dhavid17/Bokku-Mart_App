import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';

// Sign in tokens live in the phone's own vault: Keychain on iPhone, Keystore on Android.
// On the website they stay in memory only, never in localStorage, so a page reload signs you out.
const memory = new Map<string, string>();
const PART = 1800;
const safe = (k: string) => k.replace(/[^\w.-]/g, '_');
const options: SecureStore.SecureStoreOptions = { keychainAccessible: SecureStore.WHEN_UNLOCKED_THIS_DEVICE_ONLY };

async function clear(key: string) {
  const n = Number(await SecureStore.getItemAsync(`${key}.n`, options)) || 0;
  await SecureStore.deleteItemAsync(`${key}.n`, options);
  for (let i = 0; i < n; i++) await SecureStore.deleteItemAsync(`${key}.${i}`, options);
}

export const vault = {
  async getItem(name: string): Promise<string | null> {
    if (Platform.OS === 'web') return memory.get(name) ?? null;
    const key = safe(name);
    const n = Number(await SecureStore.getItemAsync(`${key}.n`, options)) || 0;
    let out = '';
    for (let i = 0; i < n; i++) {
      const part = await SecureStore.getItemAsync(`${key}.${i}`, options);
      if (part === null) return null;
      out += part;
    }
    return n ? out : null;
  },
  async setItem(name: string, value: string): Promise<void> {
    if (Platform.OS === 'web') { memory.set(name, value); return; }
    const key = safe(name);
    await clear(key);
    const n = Math.ceil(value.length / PART);
    for (let i = 0; i < n; i++) await SecureStore.setItemAsync(`${key}.${i}`, value.slice(i * PART, (i + 1) * PART), options);
    // The count is written last, so a half saved session is never read back.
    await SecureStore.setItemAsync(`${key}.n`, String(n), options);
  },
  async removeItem(name: string): Promise<void> {
    if (Platform.OS === 'web') { memory.delete(name); return; }
    await clear(safe(name));
  },
};
