/**
 * One shape for every purchase or sale the pages show, wherever it lives: a real order (Supabase,
 * my_orders()) or a demo purchase kept in this browser. Mis entradas, Mis ventas and the wallet
 * only know this shape. Pure: no React, no storage.
 */
import type { EscrowState } from "@/lib/domain/escrow";
import type { Purchase } from "@/lib/domain/purchases";

export interface OrderDispute {
  reason: string;
  status: "abierta" | "reembolsada" | "liberada";
  note?: string;
}

export interface OrderView {
  id: string;
  source: "demo" | "real";
  role: "comprador" | "vendedor";
  state: EscrowState;
  price: number;
  fee: number;
  total: number;
  listingId: string;
  eventSlug: string;
  eventName: string;
  ticketType: string;
  /** The other party's display name. */
  counterpart: string;
  /** ISO start of the event, when known. */
  startsAt?: string;
  venue?: string;
  /** Allied events re-issue the ticket officially; the others are transferred by the seller. */
  allied: boolean;
  /** Name on the re-issued ticket. */
  holder: string;
  /** Code under the QR. Only the buyer ever gets it. */
  code: string | null;
  createdAt: number;
  updatedAt: number;
  /** When the payment is released to the seller if nobody disputes. */
  releaseAt?: number;
  /** When an unpaid order stops being reserved. */
  expiresAt?: number;
  /** Why it was refunded (re-issue failed, or the dispute's resolution). */
  reason?: string;
  dispute?: OrderDispute;
  /** Seeded sample shown in the demo. */
  example?: boolean;
}

/** Row of public.my_orders() (0011_checkout.sql). */
export interface OrderRow {
  id: string;
  role: "comprador" | "vendedor";
  state: EscrowState;
  price: number;
  fee: number;
  total: number;
  expires_at: string | null;
  release_at: string | null;
  created_at: string;
  updated_at: string;
  listing_id: string;
  offer_id: string | null;
  event_slug: string;
  event_name: string;
  event_starts_at: string;
  venue: string;
  city: string;
  allied: boolean;
  ticket_type: string;
  counterpart: string | null;
  holder_name: string | null;
  ticket_code: string | null;
  issued_at: string | null;
  dispute_reason: string | null;
  dispute_status: OrderDispute["status"] | null;
  dispute_note: string | null;
}

const EVENT_LENGTH_MS = 6 * 3_600_000;

export function fromRow(r: OrderRow): OrderView {
  const dispute: OrderDispute | undefined =
    r.dispute_reason && r.dispute_status ? { reason: r.dispute_reason, status: r.dispute_status, note: r.dispute_note ?? undefined } : undefined;
  return {
    id: r.id,
    source: "real",
    role: r.role,
    state: r.state,
    price: r.price,
    fee: r.fee,
    total: r.total,
    listingId: r.listing_id,
    eventSlug: r.event_slug,
    eventName: r.event_name,
    ticketType: r.ticket_type,
    counterpart: r.counterpart ?? (r.role === "comprador" ? "Vendedor" : "Comprador"),
    startsAt: r.event_starts_at,
    venue: r.venue,
    allied: r.allied,
    holder: r.holder_name ?? "",
    code: r.ticket_code,
    createdAt: Date.parse(r.created_at),
    updatedAt: Date.parse(r.updated_at),
    releaseAt: r.release_at ? Date.parse(r.release_at) : undefined,
    expiresAt: r.expires_at ? Date.parse(r.expires_at) : undefined,
    reason: r.state === "refunded" ? (dispute?.note ?? (dispute ? undefined : "La productora no pudo reemitir la entrada.")) : undefined,
    dispute,
  };
}

/** A demo purchase as an order. Demo events are shown as allied (official re-issue). */
export function fromPurchase(p: Purchase, now: number, startsAt?: string): OrderView {
  const past = !!startsAt && Date.parse(startsAt) + EVENT_LENGTH_MS < now;
  let state: EscrowState = p.status === "retenido" ? "held" : p.status === "rechazada" ? "refunded" : past ? "released" : "reissued";
  if (p.dispute) state = p.dispute.status === "abierta" ? "disputed" : p.dispute.status === "reembolsada" ? "refunded" : "released";
  return {
    id: p.id,
    source: "demo",
    role: "comprador",
    state,
    price: p.price,
    fee: p.fee,
    total: p.total,
    listingId: p.listingId,
    eventSlug: p.eventSlug,
    eventName: p.eventName,
    ticketType: p.ticketType,
    counterpart: p.sellerName,
    startsAt,
    allied: true,
    holder: p.holder,
    code: p.status === "reemitida" ? p.code : null,
    createdAt: p.createdAt,
    updatedAt: p.updatedAt,
    reason: state === "refunded" ? (p.dispute?.note ?? p.reason) : undefined,
    dispute: p.dispute ? { reason: p.dispute.reason, status: p.dispute.status, note: p.dispute.note } : undefined,
    example: p.example,
  };
}

export type OrderGroup = "activas" | "proceso" | "reembolsadas" | "pasadas";

/** Where a buyer's order is listed in Mis entradas. Cancelled orders (never paid) are not listed. */
export function orderGroup(o: OrderView, now: number): OrderGroup | null {
  if (o.state === "cancelled") return null;
  if (o.state === "refunded") return "reembolsadas";
  if (o.state === "pending_payment" || o.state === "held" || o.state === "disputed") return "proceso";
  if (o.state === "released") return "pasadas";
  if (o.startsAt && Date.parse(o.startsAt) + EVENT_LENGTH_MS < now) return "pasadas";
  return "activas";
}

/** The buyer may report a problem while the payment is still held. */
export function canDispute(o: OrderView): boolean {
  return o.role === "comprador" && (o.state === "held" || o.state === "reissued" || o.state === "transferred" || o.state === "checked_in");
}

const HELD: EscrowState[] = ["held", "reissued", "transferred", "checked_in", "disputed"];

export interface WalletMovement {
  id: string;
  at: number;
  label: string;
  detail: string;
  /** Positive: money to you. Negative: money you paid. */
  amount: number;
}

export interface Wallet {
  /** Money you can use: sales already released, plus demo refunds (real refunds go back to your card). */
  available: number;
  /** What you paid that the guarantee still holds. */
  held: number;
  /** Sales paid by the buyer and not released to you yet. */
  receivable: number;
  movements: WalletMovement[];
}

export function walletOf(orders: OrderView[]): Wallet {
  const w: Wallet = { available: 0, held: 0, receivable: 0, movements: [] };
  for (const o of orders) {
    if (o.state === "pending_payment" || o.state === "cancelled") continue;
    const detail = `${o.eventName} · ${o.ticketType}`;
    if (o.role === "comprador") {
      w.movements.push({ id: `${o.id}-pago`, at: o.createdAt, label: "Pago retenido", detail, amount: -o.total });
      if (HELD.includes(o.state)) w.held += o.total;
      if (o.state === "refunded") {
        if (o.source === "demo") w.available += o.total;
        w.movements.push({ id: `${o.id}-reembolso`, at: o.updatedAt, label: "Reembolso", detail, amount: o.total });
      }
    } else {
      if (HELD.includes(o.state)) w.receivable += o.price;
      if (o.state === "released") {
        w.available += o.price;
        w.movements.push({ id: `${o.id}-venta`, at: o.updatedAt, label: "Venta cobrada", detail, amount: o.price });
      }
    }
  }
  w.movements.sort((a, b) => b.at - a.at);
  return w;
}

/** Seller-facing words for each state (Mis ventas). */
export function saleLabel(o: OrderView): { title: string; detail: string } {
  switch (o.state) {
    case "pending_payment":
      return { title: "Reservada", detail: "El comprador tiene 10 minutos para pagar." };
    case "held":
      return o.allied
        ? { title: "Pagada: reemitiendo", detail: "La productora está emitiendo la entrada a nombre del comprador. No tienes que hacer nada." }
        : { title: "Pagada: falta que la transfieras", detail: "Transfiérele la entrada al comprador desde la ticketera y márcalo aquí. Tu pago está retenido." };
    case "reissued":
    case "transferred":
      return { title: "Entregada", detail: "Tu pago se libera 24 horas después del evento si el comprador no reporta problemas." };
    case "checked_in":
      return { title: "El comprador entró", detail: "Estamos liberando tu pago." };
    case "disputed":
      return { title: "En revisión", detail: "El comprador reportó un problema. El pago sigue retenido mientras lo revisamos." };
    case "released":
      return { title: "Cobrada", detail: "El pago quedó en tu saldo." };
    case "refunded":
      return { title: "Reembolsada", detail: "El comprador recuperó su plata. No se te pagó esta venta." };
    case "cancelled":
      return { title: "No se pagó", detail: "La entrada volvió a estar publicada." };
  }
}
