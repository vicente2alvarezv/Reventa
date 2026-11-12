"use client";

import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";
import { isSupabaseConfigured, publicConfig } from "@/lib/config";

let client: SupabaseClient | null = null;

/** Browser Supabase client (one per tab), or null while the site runs as the local demo. */
export function browserClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  client ??= createBrowserClient(publicConfig.supabaseUrl, publicConfig.supabaseKey);
  return client;
}
