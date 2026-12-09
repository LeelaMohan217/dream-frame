import 'react-native-url-polyfill/auto';

import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/**
 * True when the app talks to the Dream Frame Supabase project. Without a
 * `.env` (copy `.env.example`) the app runs on the built-in sample studio, so
 * the screens can still be designed and reviewed offline.
 */
export const live = !!url && !!anonKey && !url.includes('your-project');

function connect(): SupabaseClient {
  const client = createClient(url!, anonKey!, {
    auth: {
      // AsyncStorage needs `window` on web; during static rendering there is
      // none, so the web build keeps the session in memory there.
      storage: Platform.OS === 'web' && typeof window === 'undefined' ? undefined : AsyncStorage,
      persistSession: true,
      autoRefreshToken: true,
      // Sign-in is by SMS code, so no session ever arrives in a URL.
      detectSessionInUrl: false,
    },
  });

  // Without this the access token silently goes stale while the app is
  // backgrounded, and the first request after reopening fails with a 401.
  AppState.addEventListener('change', (state) => {
    if (state === 'active') client.auth.startAutoRefresh();
    else client.auth.stopAutoRefresh();
  });
  return client;
}

/** Only use when `live` is true. */
export const supabase: SupabaseClient = live ? connect() : (null as unknown as SupabaseClient);
