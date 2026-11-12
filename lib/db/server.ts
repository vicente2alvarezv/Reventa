import "server-only";
import { createServerClient } from "@supabase/ssr";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { cookies } from "next/headers";
import { isSupabaseConfigured, publicConfig } from "@/lib/config";
import { serverEnv } from "@/lib/server-env";

/**
 * Supabase clients for the server. Three flavours, each for one job:
 *   userClient()   acts as the signed-in user (cookies) — RLS applies. Use in actions and pages.
 *   publicClient() anonymous, no cookies — safe inside `use cache` for public catalog reads.
 *   adminClient()  service role, bypasses RLS — only after the caller has been authorized.
 */
export async function userClient(): Promise<SupabaseClient | null> {
  if (!isSupabaseConfigured()) return null;
  const store = await cookies();
  return createServerClient(publicConfig.supabaseUrl, publicConfig.supabaseKey, {
    cookies: {
      getAll: () => store.getAll(),
      setAll: (list) => {
        try {
          for (const { name, value, options } of list) store.set(name, value, options);
        } catch {
          // Called from a Server Component: cookies are read-only there; proxy.ts refreshes them.
        }
      },
    },
  });
}

export function publicClient(): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  return createClient(publicConfig.supabaseUrl, publicConfig.supabaseKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}

export function adminClient(): SupabaseClient | null {
  const key = serverEnv().SUPABASE_SERVICE_ROLE_KEY;
  if (!isSupabaseConfigured() || !key) return null;
  return createClient(publicConfig.supabaseUrl, key, { auth: { persistSession: false, autoRefreshToken: false } });
}

export interface SessionUser {
  id: string;
  email: string | null;
  isAdmin: boolean;
}

/** The verified user behind this request (getUser() validates the JWT with Supabase), or null. */
export async function currentUser(): Promise<SessionUser | null> {
  const sb = await userClient();
  if (!sb) return null;
  const { data, error } = await sb.auth.getUser();
  if (error || !data.user) return null;
  return { id: data.user.id, email: data.user.email ?? null, isAdmin: data.user.app_metadata?.role === "admin" };
}
