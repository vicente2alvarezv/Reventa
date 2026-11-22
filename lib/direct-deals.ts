"use client";

/**
 * "Trato directo" (direct-deal events only): wrappers over the SQL functions in 0009_direct_deals.sql, which hold
 * every rule. Buyer and seller get each other's WhatsApp only through these functions.
 */
import { useCallback, useEffect, useState } from "react";
import { TERMS_VERSION } from "@/lib/config";
import { browserClient } from "@/lib/db/browser";

export type DirectDealStatus = "reservada" | "vendida" | "cancelada" | "vencida" | "reportada";

export interface DirectDeal {
  id: string;
  role: "comprador" | "vendedor";
  status: DirectDealStatus;
  price: number;
  expires_at: string;
  created_at: string;
  /** When the buyer confirmed the ticket is in their name. */
  gift_received_at: string | null;
  listing_id: string;
  event_slug: string;
  event_name: string;
  ticket_type: string;
  counterpart: string | null;
  counterpart_phone: string | null;
}

const MESSAGES: Record<string, string> = {
  sesion: "Tu sesión expiró. Vuelve a entrar.",
  sin_celular: "Agrega tu celular en Mi perfil: es por donde te va a contactar el vendedor.",
  no_aplica: "Esta entrada se compra con el pago normal.",
  no_disponible: "Alguien la reservó justo antes que tú. Mira las otras entradas del evento.",
  propia: "Es tu propia entrada.",
  limite: "Ya tienes reservas abiertas. Cierra alguna antes de reservar otra.",
  no_encontrado: "No encontramos ese trato.",
  cerrado: "Este trato ya está cerrado.",
  motivo_corto: "Cuéntanos qué pasó (al menos una frase).",
  accion_invalida: "No se puede hacer eso en este trato.",
  ya_regalada: "La entrada ya te la regalaron: no se puede cancelar. Si hay un problema, repórtalo.",
};
const explain = (m?: string) => (m && MESSAGES[m.trim()]) || "No pudimos completar la acción. Intenta de nuevo.";

type Result<T = undefined> = { ok: true; data?: T } | { ok: false; error: string };

export async function requestDirectDeal(listingId: string): Promise<Result<string>> {
  const sb = browserClient();
  if (!sb) return { ok: false, error: "Disponible solo con cuentas reales." };
  const { data, error } = await sb.rpc("request_direct_deal", { p_listing: listingId, p_version: TERMS_VERSION });
  return error ? { ok: false, error: explain(error.message) } : { ok: true, data: data as string };
}

export async function closeDirectDeal(dealId: string, action: "vendida" | "cancelar" | "reportar" | "recibida", report?: string): Promise<Result> {
  const sb = browserClient();
  if (!sb) return { ok: false, error: "Disponible solo con cuentas reales." };
  const { error } = await sb.rpc("close_direct_deal", { p_deal: dealId, p_action: action, p_report: report ?? null });
  return error ? { ok: false, error: explain(error.message) } : { ok: true };
}

export function useDirectDeals(enabled: boolean) {
  const [deals, setDeals] = useState<DirectDeal[] | null>(null);
  const reload = useCallback(async () => {
    const sb = browserClient();
    if (!sb) return;
    const { data } = await sb.rpc("my_direct_deals");
    setDeals((data as DirectDeal[] | null) ?? []);
  }, []);
  useEffect(() => {
    if (!enabled) return;
    const tick = () => {
      if (document.visibilityState === "visible") void reload();
    };
    tick();
    const id = window.setInterval(tick, 20_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [enabled, reload]);
  return { deals, reload };
}

/** wa.me link with a first message already written, so nobody has to start from zero. */
export function whatsappLink(phone: string, text: string): string {
  return `https://wa.me/${phone.replace(/\D/g, "")}?text=${encodeURIComponent(text)}`;
}
