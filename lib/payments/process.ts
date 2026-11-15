import type { EscrowState } from "@/lib/domain/escrow";
import type { TicketIssuerAdapter } from "@/lib/integrations/issuers/types";
import type { PaymentProvider, PaymentWebhook } from "@/lib/integrations/payment/types";

/**
 * What happens when the payment gateway tells us something (PLAN §4). Framework-free so it runs the
 * same from the webhook route, from the checkout action (mock provider) and from the tests:
 *   1. the provider verifies the signature and parses the event;
 *   2. the event is recorded once (webhook_events): a repeat is acknowledged and ignored;
 *   3. the order moves through transition_escrow(), keyed by the event id (idempotent);
 *   4. for allied events the ticket is re-issued in the buyer's name right away.
 * `db` is a service-role client: these functions are not callable from the browser.
 */
export interface ServerDb {
  rpc(fn: string, args?: Record<string, unknown>): PromiseLike<{ data: unknown; error: { message: string } | null }>;
}

export type ProcessResult =
  | { ok: true; duplicate: boolean; state: EscrowState }
  | { ok: false; status: 400 | 401 | 409 | 500; error: string };

interface OrderContext {
  id: string;
  state: EscrowState;
  total: number;
  allied: boolean;
  event_slug: string;
  buyer_id: string;
  buyer_name: string | null;
}

async function call<T>(db: ServerDb, fn: string, args: Record<string, unknown>): Promise<T> {
  const { data, error } = await db.rpc(fn, args);
  if (error) throw new Error(error.message);
  return data as T;
}

async function orderContext(db: ServerDb, orderId: string): Promise<OrderContext | null> {
  const rows = await call<OrderContext[] | OrderContext | null>(db, "order_context", { p_order: orderId });
  return Array.isArray(rows) ? (rows[0] ?? null) : rows;
}

/** Re-issues the ticket of a paid order of an allied event. Safe to call again: keyed by the order. */
export async function reissueIfAllied(db: ServerDb, issuer: TicketIssuerAdapter, orderId: string): Promise<EscrowState | null> {
  const o = await orderContext(db, orderId);
  if (!o || !o.allied || o.state !== "held") return o?.state ?? null;
  const result = await issuer.reissue({ orderId, eventSlug: o.event_slug, holderName: o.buyer_name ?? "", idempotencyKey: `reissue:${orderId}` });
  return call<EscrowState>(db, "issue_ticket", { p_order: orderId, p_ok: result.ok, p_code: result.ok ? result.code : null, p_key: `reissue:${orderId}` });
}

export async function processPaymentWebhook(db: ServerDb, provider: PaymentProvider, issuer: TicketIssuerAdapter, rawBody: string, headers: Headers): Promise<ProcessResult> {
  let event: PaymentWebhook;
  try {
    event = await provider.parseWebhook(rawBody, headers);
  } catch {
    return { ok: false, status: 401, error: "firma_invalida" };
  }
  try {
    const order = await orderContext(db, event.orderId);
    if (!order) return { ok: false, status: 400, error: "orden_no_existe" };
    // The gateway must be talking about the amount we asked for.
    if (event.amount !== order.total) return { ok: false, status: 400, error: "monto_distinto" };

    const fresh = await call<boolean>(db, "record_webhook", { p_provider: provider.name, p_external_id: event.eventId, p_payload: JSON.parse(rawBody) });
    if (event.type === "refund_completed") return { ok: true, duplicate: !fresh, state: order.state };

    let state: EscrowState;
    try {
      state = await call<EscrowState>(db, "transition_escrow", {
        p_order: event.orderId,
        p_event: event.type,
        p_actor: "provider",
        p_key: `${provider.name}:${event.eventId}`,
        p_actor_id: null,
        p_ref: event.chargeId,
      });
    } catch (e) {
      // E.g. the approval arrived after the 10 minutes ran out: the order is cancelled and the
      // gateway must give the money back. Reported as a conflict so it is retried/alerted, not lost.
      return { ok: false, status: 409, error: e instanceof Error ? e.message : "estado_invalido" };
    }
    if (state === "held") state = (await reissueIfAllied(db, issuer, event.orderId)) ?? state;
    return { ok: true, duplicate: !fresh, state };
  } catch (e) {
    console.error("payment webhook:", e instanceof Error ? e.message : e);
    return { ok: false, status: 500, error: "error_interno" };
  }
}
