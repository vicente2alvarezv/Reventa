/**
 * Buyer purchases ("Mis entradas"). Pure rules; persistence lives in lib/purchases-store.ts.
 * Mirrors the escrow promise: the payment is held, the ticket is re-issued to the buyer,
 * and if re-issue fails the money comes back.
 */
import { priceBreakdown } from "@/lib/domain/pricing";

/** In the demo, re-issue "finishes" after this long. */
export const DEMO_REISSUE_MS = 8000;

export type PurchaseStatus =
  | "retenido" // paid, money held, re-issue in progress
  | "reemitida" // new QR in the buyer's name: accepted
  | "rechazada"; // re-issue failed: refunded

export type PurchaseGroup = "activas" | "proceso" | "rechazadas" | "pasadas";

export interface Purchase {
  id: string;
  listingId: string;
  eventSlug: string;
  eventName: string;
  ticketType: string;
  sellerName: string;
  price: number;
  fee: number;
  total: number;
  /** Name the ticket is re-issued to. */
  holder: string;
  /** Short human code printed under the QR. */
  code: string;
  status: PurchaseStatus;
  /** Demo only: decided at checkout so the result is stable across reloads. */
  outcome: "ok" | "falla";
  reason?: string;
  createdAt: number;
  updatedAt: number;
  /** Seeded sample shown in the demo. */
  example?: boolean;
  /** "Tengo un problema": the payment stays held until it is resolved. */
  dispute?: { reason: string; at: number; status: "abierta" | "reembolsada" | "liberada"; note?: string };
}

/** In the demo nobody is on the other side: a reported problem is refunded after this long. */
export const DEMO_DISPUTE_MS = 12000;
export const DEMO_DISPUTE_NOTE = "Revisamos tu reclamo y te devolvimos el total. (En la demostración se resuelve solo.)";

export function openDemoDispute(p: Purchase, reason: string, now: number): Purchase {
  if (p.dispute || p.status === "rechazada") return p;
  return { ...p, dispute: { reason: reason.trim().slice(0, 1000), at: now, status: "abierta" }, updatedAt: now };
}

export const REJECT_REASON = "La productora no pudo reemitir la entrada: el código original ya había sido usado.";

/** Stable per listing: about one in five demo purchases fails, so both outcomes can be seen. */
export function demoOutcome(listingId: string): "ok" | "falla" {
  let h = 0;
  for (const ch of listingId) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % 5 === 3 ? "falla" : "ok";
}

export function purchaseCode(id: string): string {
  let h = 2166136261;
  for (const ch of id) h = Math.imul(h ^ ch.charCodeAt(0), 16777619) >>> 0;
  return `RVT-${h.toString(36).toUpperCase().padStart(7, "0").slice(-7)}`;
}

export interface NewPurchase {
  listingId: string;
  eventSlug: string;
  eventName: string;
  ticketType: string;
  sellerName: string;
  /** Agreed ticket price (listing price or accepted offer), CLP integer. */
  price: number;
  holder: string;
  outcome?: "ok" | "falla";
  example?: boolean;
}

export function createPurchase(input: NewPurchase, now: number, id: string): Purchase {
  const b = priceBreakdown(input.price);
  return {
    ...input,
    id,
    fee: b.fee,
    total: b.total,
    code: purchaseCode(id),
    status: "retenido",
    outcome: input.outcome ?? demoOutcome(input.listingId),
    createdAt: now,
    updatedAt: now,
  };
}

/** Applies the demo re-issue result once its time has come. */
export function advancePurchase(p: Purchase, now: number): Purchase {
  if (p.dispute?.status === "abierta") {
    if (now - p.dispute.at < DEMO_DISPUTE_MS) return p;
    return { ...p, dispute: { ...p.dispute, status: "reembolsada", note: DEMO_DISPUTE_NOTE }, updatedAt: now };
  }
  if (p.status !== "retenido" || now - p.createdAt < DEMO_REISSUE_MS) return p;
  return p.outcome === "ok"
    ? { ...p, status: "reemitida", updatedAt: now }
    : { ...p, status: "rechazada", reason: REJECT_REASON, updatedAt: now };
}

/** Where a purchase is listed. `startsAt` is the event start (ISO), if known. */
export function purchaseGroup(p: Purchase, now: number, startsAt?: string): PurchaseGroup {
  if (p.status === "retenido") return "proceso";
  if (p.status === "rechazada") return "rechazadas";
  if (startsAt && Date.parse(startsAt) + 6 * 60 * 60 * 1000 < now) return "pasadas";
  return "activas";
}

export interface WalletMovement {
  id: string;
  at: number;
  label: string;
  detail: string;
  /** Positive: money to you. Negative: money you paid. */
  amount: number;
}

export interface WalletSummary {
  /** Refunds credited to the wallet (demo: rejected purchases). */
  available: number;
  /** Paid and still held by the escrow until you get in. */
  held: number;
  movements: WalletMovement[];
}

export function walletSummary(purchases: Purchase[], now: number, startsAt: (slug: string) => string | undefined = () => undefined): WalletSummary {
  let available = 0;
  let held = 0;
  const movements: WalletMovement[] = [];
  for (const p of purchases) {
    movements.push({ id: `${p.id}-pago`, at: p.createdAt, label: "Pago retenido", detail: `${p.eventName} · ${p.ticketType}`, amount: -p.total });
    if (p.status === "rechazada") {
      available += p.total;
      movements.push({ id: `${p.id}-reembolso`, at: p.updatedAt, label: "Reembolso", detail: `${p.eventName} · no se pudo reemitir`, amount: p.total });
    } else if (purchaseGroup(p, now, startsAt(p.eventSlug)) !== "pasadas") {
      held += p.total;
    }
  }
  movements.sort((a, b) => b.at - a.at);
  return { available, held, movements };
}
