"use client";

/**
 * The visitor's orders, demo and real together (lib/domain/orders.ts has the shape and the rules).
 * Real ones come from my_orders() and refresh every 20 seconds while the page is visible, so buyer
 * and seller see each other's steps without reloading.
 */
import { useCallback, useEffect, useMemo, useState } from "react";
import { useAccount } from "@/lib/account";
import { browserClient } from "@/lib/db/browser";
import { fromPurchase, fromRow, type OrderRow, type OrderView } from "@/lib/domain/orders";
import { disputePurchase, usePurchases } from "@/lib/purchases-store";
import { useClock } from "@/lib/use-clock";

const MESSAGES: Record<string, string> = {
  sesion: "Tu sesión expiró. Vuelve a entrar.",
  no_encontrada: "No encontramos esa compra.",
  motivo_corto: "Cuéntanos qué pasó (al menos una frase).",
  estado_invalido: "Esta compra ya no admite ese paso.",
  reemision_oficial: "En este evento la productora reemite la entrada: no tienes que transferirla.",
};
const explain = (m?: string) => (m && MESSAGES[m.trim()]) || "No pudimos completar la acción. Intenta de nuevo.";

export type ActionResult = { ok: true } | { ok: false; error: string };

interface OrdersCache {
  uid: string;
  rows: OrderRow[];
}
const CACHE_KEY = "revent.ordenes.v1";

function readCache(): OrdersCache | null {
  if (typeof window === "undefined") return null;
  try {
    const parsed = JSON.parse(window.localStorage.getItem(CACHE_KEY) ?? "null") as OrdersCache | null;
    return parsed && typeof parsed.uid === "string" && Array.isArray(parsed.rows) ? parsed : null;
  } catch {
    return null;
  }
}

function writeCache(value: OrdersCache | null) {
  try {
    if (value) window.localStorage.setItem(CACHE_KEY, JSON.stringify(value));
    else window.localStorage.removeItem(CACHE_KEY);
  } catch {
    /* storage unavailable: online only */
  }
}

/** Signing out leaves no tickets behind on a shared phone. */
export const forgetOrders = () => writeCache(null);

type Listener = () => void;
const reloaders = new Set<Listener>();
/** Asks every mounted useOrders() to fetch again (after paying, disputing, transferring). */
export const reloadOrders = () => reloaders.forEach((r) => r());

export function useOrders(startsAt: (slug: string) => string | undefined = () => undefined): { orders: OrderView[]; ready: boolean } {
  const account = useAccount();
  const purchases = usePurchases();
  const now = useClock();
  // Starts from what this device saw last, so Mis entradas opens in a venue with no signal.
  const [cache, setCache] = useState<OrdersCache | null>(readCache);
  const real = account?.mode === "real";
  const uid = real ? account.id : null;
  const rows = cache && cache.uid === uid ? cache.rows : null;

  const reload = useCallback(async () => {
    const sb = browserClient();
    if (!sb) return;
    const { data: session } = await sb.auth.getSession();
    const me = session.session?.user.id;
    if (!me) return;
    const { data, error } = await sb.rpc("my_orders");
    if (error) return; // offline or a hiccup: keep showing what we have
    const next = { uid: me, rows: (data as OrderRow[] | null) ?? [] };
    writeCache(next);
    setCache(next);
  }, []);

  useEffect(() => {
    if (!real) return;
    const tick = () => {
      if (document.visibilityState === "visible") void reload();
    };
    tick();
    reloaders.add(tick);
    const id = window.setInterval(tick, 20_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      reloaders.delete(tick);
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [real, reload]);

  // Demo states that depend on the clock (an event that already happened) change at most once a minute.
  const minute = Math.floor(now / 60_000);
  const orders = useMemo(() => {
    const at = minute * 60_000;
    const demo = purchases.map((p) => fromPurchase(p, at, startsAt(p.eventSlug)));
    const mine = real ? (rows ?? []).map(fromRow) : [];
    return [...mine, ...demo].sort((a, b) => b.createdAt - a.createdAt);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- startsAt is a lookup, stable in practice
  }, [purchases, rows, real, minute]);

  return { orders, ready: account !== undefined && (!real || rows !== null) };
}

export async function openDispute(o: OrderView, reason: string): Promise<ActionResult> {
  if (reason.trim().length < 10) return { ok: false, error: MESSAGES.motivo_corto };
  if (o.source === "demo") {
    disputePurchase(o.id, reason);
    return { ok: true };
  }
  const sb = browserClient();
  if (!sb) return { ok: false, error: explain() };
  const { error } = await sb.rpc("open_dispute", { p_order: o.id, p_reason: reason.trim() });
  if (error) return { ok: false, error: explain(error.message) };
  reloadOrders();
  return { ok: true };
}

export async function markTransferred(o: OrderView): Promise<ActionResult> {
  const sb = browserClient();
  if (!sb || o.source !== "real") return { ok: false, error: explain() };
  const { error } = await sb.rpc("seller_mark_transferred", { p_order: o.id });
  if (error) return { ok: false, error: explain(error.message) };
  reloadOrders();
  return { ok: true };
}
