import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { vault } from './session';

// Both values are public by design. What each person may do is decided by the rules in the database.
// Secret keys never go in an app. They live in the server functions.
const url = process.env.EXPO_PUBLIC_SUPABASE_URL ?? '';
const key = process.env.EXPO_PUBLIC_SUPABASE_KEY ?? '';

if (key.startsWith('sb_secret_')) throw new Error('A secret key was put in the app. Use the publishable key.');

/** With no server set, the app runs in pitch mode with sample data and no accounts. */
export const live = url.startsWith('https://') && key.length > 20;

export const server: SupabaseClient | null = live
  ? createClient(url, key, { auth: { storage: vault, persistSession: true, autoRefreshToken: true, detectSessionInUrl: false } })
  : null;

/** Calls one server function and returns its answer, or throws words a shopper can read. */
export async function ask<T>(name: string, args: Record<string, unknown> = {}): Promise<T> {
  if (!server) throw new Error('This needs the live server.');
  const { data, error } = await server.rpc(name, args);
  if (error) throw new Error(/^PT\d{3}$/.test(error.code) ? error.message : 'That did not go through. Check your network and try again.');
  return data as T;
}
