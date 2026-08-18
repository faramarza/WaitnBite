import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';

import { setting } from './config';

/**
 * Supabase client.
 *
 * Created lazily and only when a URL and anon key are configured, so a build
 * with no backend never constructs one — the app stays fully local instead of
 * failing at import time.
 *
 * The anon key is *designed* to ship in clients: it grants nothing on its own,
 * and every table is protected by row-level security keyed to `auth.uid()`.
 * See `supabase/schema.sql` for the policies that make that true.
 */

let client: SupabaseClient | null = null;
let resolved = false;

export function supabase(): SupabaseClient | null {
  if (resolved) return client;
  resolved = true;

  const supabaseUrl = setting('supabaseUrl');
  const supabaseAnonKey = setting('supabaseAnonKey');
  if (!supabaseUrl || !supabaseAnonKey) return null;

  client = createClient(supabaseUrl, supabaseAnonKey, {
    auth: {
      storage: AsyncStorage,
      // Sessions must survive app restarts, and there's no browser URL to parse
      // on native — the OAuth redirect is handled explicitly instead.
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  });
  return client;
}

export function isSupabaseConfigured(): boolean {
  return supabase() !== null;
}
