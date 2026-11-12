/**
 * Buyer offers (PLAN §4 "Oferta"). Pure rules; persistence lives elsewhere.
 * Nothing is charged when offering. An accepted offer goes to the normal checkout.
 */
import { priceBreakdown, type FeeConfig, DEFAULT_FEE } from "@/lib/domain/pricing";

export const OFFER_MIN_RATIO = 0.3;
export const SELLER_RESPONSE_MS = 2 * 60 * 60 * 1000; // 2 h to answer
export const PAY_WINDOW_MS = 15 * 60 * 1000; // 15 min to pay an accepted offer
export const MAX_ROUNDS = 2;

export type OfferStatus =
  | "pendiente" // waiting for the seller
  | "contraoferta" // seller proposed another amount; waiting for the buyer
  | "aceptada" // buyer must pay within PAY_WINDOW_MS
  | "rechazada"
  | "vencida"
  | "retirada"
  | "pagada"; // buyer paid the accepted amount: now a purchase in Mis entradas

export interface Offer {
  id: string;
  listingId: string;
  eventSlug: string;
  eventName: string;
  ticketType: string;
  sellerName: string;
  listingPrice: number;
  amount: number;
  counterAmount?: number;
  status: OfferStatus;
  createdAt: number;
  updatedAt: number;
  /** When the current step expires (seller answer, buyer answer or payment). */
  expiresAt: number;
  rounds: number;
}

/**
 * No maximum in general: a buyer may offer above the listing price if they want to.
 * The exception is a legal ceiling (`maxAmount`): professional football (Ley 19.327)
 * can never be resold above the official price, and an offer is a resale price too.
 */
export type OfferError = "no_entero" | "muy_bajo" | "sobre_maximo";

export function minOffer(listingPrice: number): number {
  return Math.ceil((listingPrice * OFFER_MIN_RATIO) / 100) * 100;
}

/** Legal ceiling for an offer on this listing, or null when there is none. */
export function maxOffer(regulated: boolean, officialPrice: number): number | null {
  return regulated ? officialPrice : null;
}

export function validateOffer(amount: number, listingPrice: number, maxAmount: number | null = null): OfferError | null {
  if (!Number.isInteger(amount) || amount <= 0) return "no_entero";
  if (amount < minOffer(listingPrice)) return "muy_bajo";
  if (maxAmount !== null && amount > maxAmount) return "sobre_maximo";
  return null;
}

export function offerErrorMessage(
  error: OfferError,
  listingPrice: number,
  fmt: (n: number) => string,
  maxAmount: number | null = null,
): string {
  switch (error) {
    case "no_entero":
      return "Escribe un monto en pesos, sin puntos ni decimales.";
    case "muy_bajo":
      return `La oferta mínima es ${fmt(minOffer(listingPrice))}.`;
    case "sobre_maximo":
      return `Por ley, esta entrada no se puede pagar sobre el precio oficial: ofrece hasta ${fmt(maxAmount ?? listingPrice)}.`;
  }
}

export function offerTotal(amount: number, fee: FeeConfig = DEFAULT_FEE) {
  return priceBreakdown(amount, fee);
}

/** Parses "16.500", "$16500" or "16500" into an integer CLP amount. */
export function parseClp(input: string): number {
  const digits = input.replace(/[^\d]/g, "");
  return digits ? Number(digits) : NaN;
}

const round500 = (n: number) => Math.round(n / 500) * 500;

/**
 * Demo-only stand-in for a real seller: accepts offers ≥ 85% of the price,
 * counters between 70% and 85% (midpoint), rejects below 70%.
 */
export function simulatedSellerAnswer(amount: number, listingPrice: number, rounds: number) {
  const ratio = amount / listingPrice;
  if (ratio >= 0.85) return { status: "aceptada" as const };
  if (ratio >= 0.7 && rounds < MAX_ROUNDS) {
    return { status: "contraoferta" as const, counterAmount: Math.min(round500((amount + listingPrice) / 2), listingPrice) };
  }
  return { status: "rechazada" as const };
}

export function createOffer(
  input: Omit<Offer, "id" | "status" | "createdAt" | "updatedAt" | "expiresAt" | "rounds" | "counterAmount">,
  now: number,
  id: string,
): Offer {
  return { ...input, id, status: "pendiente", createdAt: now, updatedAt: now, expiresAt: now + SELLER_RESPONSE_MS, rounds: 1 };
}

/** Expires whatever step has run out of time. */
export function expire(offer: Offer, now: number): Offer {
  const open = offer.status === "pendiente" || offer.status === "contraoferta" || offer.status === "aceptada";
  return open && now > offer.expiresAt ? { ...offer, status: "vencida", updatedAt: now } : offer;
}

export function applySellerAnswer(offer: Offer, now: number): Offer {
  if (offer.status !== "pendiente") return offer;
  const ans = simulatedSellerAnswer(offer.amount, offer.listingPrice, offer.rounds);
  if (ans.status === "aceptada") return { ...offer, status: "aceptada", updatedAt: now, expiresAt: now + PAY_WINDOW_MS };
  if (ans.status === "contraoferta")
    return { ...offer, status: "contraoferta", counterAmount: ans.counterAmount, updatedAt: now, expiresAt: now + SELLER_RESPONSE_MS };
  return { ...offer, status: "rechazada", updatedAt: now };
}

export function acceptCounter(offer: Offer, now: number): Offer {
  if (offer.status !== "contraoferta" || offer.counterAmount === undefined) return offer;
  return { ...offer, amount: offer.counterAmount, status: "aceptada", updatedAt: now, expiresAt: now + PAY_WINDOW_MS, rounds: offer.rounds + 1 };
}

export function withdraw(offer: Offer, now: number): Offer {
  return offer.status === "pendiente" || offer.status === "contraoferta" ? { ...offer, status: "retirada", updatedAt: now } : offer;
}

export function markPaid(offer: Offer, now: number): Offer {
  return offer.status === "aceptada" ? { ...offer, status: "pagada", updatedAt: now } : offer;
}

export const offerGroup = (s: OfferStatus): "pendientes" | "aceptadas" | "cerradas" =>
  s === "pendiente" || s === "contraoferta" ? "pendientes" : s === "aceptada" || s === "pagada" ? "aceptadas" : "cerradas";
