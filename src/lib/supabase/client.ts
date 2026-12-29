import { createClient, type SupabaseClient } from "@supabase/supabase-js";

const globalForBrowserSupabase = globalThis as unknown as {
  __ssdupBrowserSupabase?: SupabaseClient;
};

/**
 * Browser-safe Supabase client restricted to NEXT_PUBLIC_* keys.
 * Used exclusively for Realtime websocket subscription pulses — never holds
 * service-role credentials and never queries restricted PII directly.
 */
export function getSupabaseBrowserClient(): SupabaseClient | null {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  if (!url || !anonKey) {
    return null;
  }
  if (!globalForBrowserSupabase.__ssdupBrowserSupabase) {
    globalForBrowserSupabase.__ssdupBrowserSupabase = createClient(url, anonKey, {
      realtime: {
        params: {
          eventsPerSecond: 5,
        },
      },
    });
  }
  return globalForBrowserSupabase.__ssdupBrowserSupabase;
}
