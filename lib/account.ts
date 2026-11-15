"use client";

/**
 * The visitor's account, wherever it lives. One hook for every component:
 *   - demo (no Supabase): the account typed in Mi perfil, kept in this browser (lib/local-store.ts);
 *   - real (Supabase): the signed-in user and their profile, refreshed when the session changes.
 */
import { useSyncExternalStore } from "react";
import { isSupabaseConfigured, TERMS_VERSION } from "@/lib/config";
import { browserClient } from "@/lib/db/browser";
import { accountStore } from "@/lib/local-store";

export interface AccountView {
  mode: "demo" | "real";
  id: string | null;
  name: string;
  email: string;
  phone: string | null;
  emailVerified: boolean;
  phoneVerified: boolean;
  /** Accepted the current terms and privacy notice. */
  termsAccepted: boolean;
  isAdmin: boolean;
}

type RealState = { status: "loading" } | { status: "ready"; account: AccountView | null };

let real: RealState = { status: "loading" };
const listeners = new Set<() => void>();
let started = false;

function emit(next: RealState) {
  real = next;
  listeners.forEach((l) => l());
}

export async function reloadAccount() {
  const sb = browserClient();
  if (!sb) return;
  const { data, error } = await sb.auth.getUser();
  let user = data.user;
  // No signal (inside a venue): trust the session stored on this device so Mis entradas still opens.
  if (!user && error && typeof navigator !== "undefined" && !navigator.onLine) user = (await sb.auth.getSession()).data.session?.user ?? null;
  if (!user) return emit({ status: "ready", account: null });
  const [{ data: profile }, { count }] = await Promise.all([
    sb.from("profiles").select("display_name, email, phone, email_verified, phone_verified").eq("user_id", user.id).maybeSingle(),
    sb.from("consents").select("id", { count: "exact", head: true }).eq("user_id", user.id).eq("kind", "terminos").eq("version", TERMS_VERSION),
  ]);
  emit({
    status: "ready",
    account: {
      mode: "real",
      id: user.id,
      name: profile?.display_name ?? user.email?.split("@")[0] ?? "Tu cuenta",
      email: profile?.email ?? user.email ?? "",
      phone: profile?.phone ?? null,
      emailVerified: profile?.email_verified ?? !!user.email_confirmed_at,
      phoneVerified: profile?.phone_verified ?? false,
      termsAccepted: (count ?? 0) > 0,
      isAdmin: user.app_metadata?.role === "admin",
    },
  });
}

function startReal() {
  if (started) return;
  started = true;
  const sb = browserClient();
  if (!sb) return;
  void reloadAccount();
  sb.auth.onAuthStateChange((event) => {
    if (event === "SIGNED_IN" || event === "SIGNED_OUT" || event === "USER_UPDATED" || event === "TOKEN_REFRESHED") void reloadAccount();
  });
}

function subscribeReal(cb: () => void) {
  startReal();
  listeners.add(cb);
  return () => listeners.delete(cb);
}

const LOADING: RealState = { status: "loading" };

/**
 * `undefined` while the real session is still loading (render nothing or a skeleton),
 * `null` when signed out, otherwise the account.
 */
export function useAccount(): AccountView | null | undefined {
  const demo = accountStore.use();
  const state = useSyncExternalStore(
    isSupabaseConfigured() ? subscribeReal : () => () => {},
    () => real,
    () => LOADING,
  );
  if (!isSupabaseConfigured()) {
    return demo
      ? { mode: "demo", id: null, name: demo.name, email: demo.email, phone: demo.phone, emailVerified: false, phoneVerified: false, termsAccepted: true, isAdmin: false }
      : null;
  }
  return state.status === "loading" ? undefined : state.account;
}

export async function signOut() {
  if (!isSupabaseConfigured()) return accountStore.write(null);
  try {
    window.localStorage.removeItem("revent.ordenes.v1"); // no tickets left behind on a shared phone
  } catch {
    /* storage unavailable */
  }
  await browserClient()?.auth.signOut();
  emit({ status: "ready", account: null });
}
