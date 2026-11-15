"use client";

/**
 * Waiting list ("Avísame"): with a real account it lives in Supabase and a new listing sends a
 * notice (and its e-mail); in the demo it is kept in this browser so the flow can be shown.
 */
import { useEffect, useSyncExternalStore } from "react";
import { useAccount } from "@/lib/account";
import { browserClient } from "@/lib/db/browser";
import { createLocalStore } from "@/lib/local-store";

export interface WaitItem {
  eventSlug: string;
  eventName: string;
  startsAt: string;
  maxPrice: number | null;
}

const demoStore = createLocalStore<WaitItem[]>("revent.espera.v1", []);

let real: WaitItem[] | null = null;
const listeners = new Set<() => void>();
const emit = (next: WaitItem[] | null) => {
  real = next;
  listeners.forEach((l) => l());
};

async function reload() {
  const sb = browserClient();
  if (!sb) return;
  const { data, error } = await sb.rpc("my_waitlist");
  if (error) return;
  emit(((data as { event_slug: string; event_name: string; starts_at: string; max_price: number | null }[] | null) ?? []).map((r) => ({ eventSlug: r.event_slug, eventName: r.event_name, startsAt: r.starts_at, maxPrice: r.max_price })));
}

const MESSAGES: Record<string, string> = {
  sesion: "Entra a tu cuenta para que podamos avisarte.",
  evento_no_disponible: "Este evento ya pasó.",
  monto_invalido: "Revisa el precio máximo.",
  limite: "Ya tienes muchas alertas. Quita alguna en Mi perfil.",
};

export type WaitResult = { ok: true } | { ok: false; error: string };

export function useWaitlist(): { items: WaitItem[]; ready: boolean; real: boolean } {
  const account = useAccount();
  const isReal = account?.mode === "real";
  const demo = demoStore.use();
  const mine = useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => real,
    () => null,
  );
  useEffect(() => {
    if (isReal && real === null) void reload();
  }, [isReal]);
  if (account === undefined) return { items: [], ready: false, real: false };
  const upcoming = (list: WaitItem[]) => list.filter((w) => Date.parse(w.startsAt) > Date.now());
  return isReal ? { items: mine ?? [], ready: mine !== null, real: true } : { items: upcoming(demo), ready: true, real: false };
}

export async function joinWaitlist(item: WaitItem, isReal: boolean): Promise<WaitResult> {
  if (!isReal) {
    demoStore.write([item, ...demoStore.read().filter((w) => w.eventSlug !== item.eventSlug)]);
    return { ok: true };
  }
  const sb = browserClient();
  if (!sb) return { ok: false, error: MESSAGES.sesion };
  const { error } = await sb.rpc("join_waitlist", { p_event_slug: item.eventSlug, p_max_price: item.maxPrice });
  if (error) return { ok: false, error: MESSAGES[error.message.trim()] ?? "No pudimos anotarte. Intenta de nuevo." };
  await reload();
  return { ok: true };
}

export async function leaveWaitlist(eventSlug: string, isReal: boolean): Promise<void> {
  if (!isReal) return demoStore.write(demoStore.read().filter((w) => w.eventSlug !== eventSlug));
  const sb = browserClient();
  if (!sb) return;
  await sb.rpc("leave_waitlist", { p_event_slug: eventSlug });
  await reload();
}
