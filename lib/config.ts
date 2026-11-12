/**
 * Public runtime configuration (safe in the browser). Values come from NEXT_PUBLIC_* variables,
 * which Next inlines at build time.
 *
 * Without Supabase variables the site runs as today's demo: account, listings and purchases live
 * in the visitor's browser. With them, accounts, publishing and verification are real.
 */
export const publicConfig = {
  supabaseUrl: process.env.NEXT_PUBLIC_SUPABASE_URL ?? "",
  /** Supabase "publishable" key (new name) or "anon" key (old name). Both are public by design. */
  supabaseKey: process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ?? "",
  /** SMS provider configured in Supabase Auth: phone must be verified with a code before selling. */
  smsEnabled: process.env.NEXT_PUBLIC_SMS_ENABLED === "true",
  /** Google provider configured in Supabase Auth. */
  googleEnabled: process.env.NEXT_PUBLIC_GOOGLE_AUTH_ENABLED === "true",
} as const;

export function isSupabaseConfigured(): boolean {
  return publicConfig.supabaseUrl.startsWith("https://") && publicConfig.supabaseKey.length > 20;
}

/** Version of the terms and privacy notice the user accepts (Ley 21.719: consent is versioned). */
export const TERMS_VERSION = "2026-11-borrador";

/** Only same-site relative paths survive a login round trip (no open redirects). */
export function safeNext(next: string | null | undefined, fallback = "/mi-perfil"): string {
  if (!next || !next.startsWith("/") || next.startsWith("//") || next.startsWith("/\\")) return fallback;
  return next;
}
