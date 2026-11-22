"use server";

import { updateTag } from "next/cache";
import { after } from "next/server";
import { z } from "zod";
import { getListing } from "@/lib/data/repo";
import { adminClient, currentUser, userClient } from "@/lib/db/server";
import type { EscrowState } from "@/lib/domain/escrow";
import { ticketIssuer } from "@/lib/integrations/issuers";
import { webhookSecret } from "@/lib/integrations/payment";
import { mockPaymentProvider } from "@/lib/integrations/payment/mock";
import { SIGNATURE_HEADER } from "@/lib/integrations/payment/signature";
import { flushEmailOutbox } from "@/lib/notify-email";
import { processPaymentWebhook } from "@/lib/payments/process";
import { serverEnv } from "@/lib/server-env";

export type PayResult = { ok: true; state: EscrowState } | { ok: false; error: string; code: string };

const MESSAGES: Record<string, string> = {
  sesion: "Tu sesión expiró. Vuelve a entrar y paga de nuevo.",
  no_disponible: "Alguien la compró justo antes que tú. Mira las otras entradas del evento.",
  propia: "Es tu propia entrada: no puedes comprarla.",
  limite: "Tienes dos compras sin pagar. Espera a que venzan (10 minutos) o págalas.",
  oferta_no_vigente: "Esta oferta ya venció. Puedes ofertar de nuevo o comprar al precio publicado.",
  trato_directo: "Esta entrada se reserva y se paga directo al vendedor.",
  evento_pasado: "Este evento ya empezó: la entrada no se puede comprar.",
  pago_rechazado: "El pago fue rechazado. No se cobró nada y la entrada volvió a estar disponible.",
  pagos_no_disponibles: "Todavía no podemos recibir pagos. Inténtalo más tarde.",
  compra_segura_pronto: "La compra segura de este evento abre muy pronto. Hoy no se cobra nada.",
};
const fail = (code: string): PayResult => ({ ok: false, code, error: MESSAGES[code] ?? "No pudimos completar la compra. No se cobró nada: inténtalo de nuevo." });

const Input = z.object({ listingId: z.string().uuid(), offerId: z.string().uuid().optional() });

/**
 * Checkout for real listings: the order is created (the listing is reserved for 10 minutes), the
 * payment provider is charged, and its signed event moves the order to "held". With the mock
 * provider nothing is charged and the result is immediate; a real gateway would send the buyer to
 * its page and answer through the webhook route instead.
 */
export async function payOrder(input: { listingId: string; offerId?: string }): Promise<PayResult> {
  const parsed = Input.safeParse(input);
  if (!parsed.success) return fail("no_disponible");
  const { listingId, offerId } = parsed.data;
  // Events in the willingness-to-pay test show the price but cannot be bought yet.
  if ((await getListing(listingId))?.event.secureTest) return fail("compra_segura_pronto");
  const user = await currentUser();
  const sb = await userClient();
  const admin = adminClient();
  if (!user || !sb) return fail("sesion");
  if (!admin) return fail("pagos_no_disponibles");

  // A reload or a double tap continues the order that is already waiting, never a second one.
  const { data: pending } = await sb.from("orders").select("id").eq("listing_id", listingId).eq("buyer_id", user.id).eq("state", "pending_payment").maybeSingle();
  let orderId = pending?.id as string | undefined;
  if (!orderId) {
    const { data, error } = await sb.rpc("create_order", { p_listing: listingId, p_offer: offerId ?? null });
    if (error || typeof data !== "string") return fail(error?.message?.trim() ?? "");
    orderId = data;
  }
  const { data: order } = await sb.from("orders").select("total").eq("id", orderId).single();
  if (!order) return fail("");

  // A real gateway redirects the buyer and answers on the webhook route; it is wired after PLAN R1.
  if (serverEnv().PAYMENTS_PROVIDER !== "mock") return fail("pagos_no_disponibles");
  const provider = mockPaymentProvider(webhookSecret());
  const request = {
    orderId,
    amount: order.total as number,
    description: "Entrada en Revent",
    returnUrl: `${serverEnv().NEXT_PUBLIC_SITE_URL}/mis-entradas`,
    idempotencyKey: `order:${orderId}`,
  };
  const charge = await provider.createCharge(request);
  const hook = provider.webhookFor(request, charge);
  const result = await processPaymentWebhook(admin, provider, ticketIssuer(), hook.body, new Headers({ [SIGNATURE_HEADER]: hook.signature }));

  updateTag("listings");
  after(() => flushEmailOutbox(admin));
  if (!result.ok) return fail(result.error);
  if (result.state === "cancelled") return fail("pago_rechazado");
  return { ok: true, state: result.state };
}

/** Called by the browser after an action that may have produced notices (offers, deals): sends their e-mails. */
export async function sendPendingEmails(): Promise<void> {
  const user = await currentUser();
  if (!user) return;
  const admin = adminClient();
  after(() => flushEmailOutbox(admin));
}
