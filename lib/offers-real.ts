"use client";

/**
 * Real offers (Supabase): thin wrappers over the SQL functions in 0005_offers.sql, which hold every
 * rule (who may do what, amounts, deadlines, reserving the listing). The page only shows results.
 */
import { useCallback, useEffect, useState } from "react";
import { browserClient } from "@/lib/db/browser";

export type RealOfferStatus = "pendiente" | "contraoferta" | "aceptada" | "rechazada" | "vencida" | "retirada" | "pagada";

export interface RealOffer {
  id: string;
  role: "comprador" | "vendedor";
  status: RealOfferStatus;
  amount: number;
  counter_amount: number | null;
  rounds: number;
  expires_at: string;
  created_at: string;
  updated_at: string;
  listing_id: string;
  listing_price: number;
  event_slug: string;
  event_name: string;
  ticket_type: string;
  counterpart: string | null;
}

/** A real listing has a database UUID; demo listings keep ids like "l-05". */
export const isRealListingId = (id: string) => /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/.test(id);

const MESSAGES: Record<string, string> = {
  sesion: "Tu sesión expiró. Vuelve a entrar.",
  no_disponible: "Esta entrada ya no está disponible.",
  propia: "No puedes ofertar por tu propia entrada.",
  muy_bajo: "La oferta es muy baja para esta entrada.",
  sobre_maximo: "Por ley, esta entrada no se puede pagar sobre el precio oficial.",
  muy_alto: "Revisa el monto.",
  limite: "Tienes muchas ofertas abiertas. Espera respuesta o retira alguna.",
  muy_tarde: "Ya es muy cerca del evento para ofertar. Puedes comprarla al precio publicado.",
  ya_ofertaste: "Ya tienes una oferta abierta por esta entrada. Revísala en Mi perfil.",
  no_encontrada: "No encontramos esa oferta.",
  ya_respondida: "Esta oferta ya fue respondida o venció.",
  sin_rondas: "Ya hubo una contraoferta: ahora solo puedes aceptar o rechazar.",
  contra_invalida: "La contraoferta tiene que ser mayor que la oferta y no más que tu precio publicado.",
  no_pagable: "Esta oferta ya no se puede pagar (venció o cambió).",
};

function explain(message: string | undefined): string {
  return (message && MESSAGES[message.trim()]) || "No pudimos completar la acción. Intenta de nuevo.";
}

type Result = { ok: true; id?: string } | { ok: false; error: string };

async function call(fn: string, args: Record<string, unknown>): Promise<Result> {
  const sb = browserClient();
  if (!sb) return { ok: false, error: "Las ofertas reales no están disponibles en la demo." };
  const { data, error } = await sb.rpc(fn, args);
  if (error) return { ok: false, error: explain(error.message) };
  return { ok: true, id: typeof data === "string" ? data : undefined };
}

export const makeOffer = (listingId: string, amount: number) => call("make_offer", { p_listing: listingId, p_amount: amount });
export const respondOffer = (offerId: string, action: "aceptar" | "rechazar" | "contraofertar", counter?: number) =>
  call("respond_offer", { p_offer: offerId, p_action: action, p_counter: counter ?? null });
export const buyerOfferAction = (offerId: string, action: "retirar" | "aceptar_contra" | "pagar") => call("buyer_offer_action", { p_offer: offerId, p_action: action });

/** My offers, sent and received. Refreshes every 15 s while the page is open, and on demand. */
export function useRealOffers(enabled: boolean) {
  const [offers, setOffers] = useState<RealOffer[] | null>(null);
  const reload = useCallback(async () => {
    const sb = browserClient();
    if (!sb) return;
    const { data } = await sb.rpc("my_offers");
    setOffers((data as RealOffer[] | null) ?? []);
  }, []);
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    const tick = () => {
      if (alive && document.visibilityState === "visible") void reload();
    };
    tick();
    const id = window.setInterval(tick, 15_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      alive = false;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [enabled, reload]);
  return { offers, reload };
}
