/**
 * Payment provider contract (PLAN R1, §1). The escrow logic never talks to a gateway directly:
 * it asks a PaymentProvider and receives webhooks, so the gateway can change (mock → Mercado Pago
 * → Webpay) without touching the state machine.
 *
 * Money model: the platform never keeps third-party funds in its own accounts (Ley Fintec 21.521).
 * `hold`/`release`/`refund` map to whatever the gateway offers for marketplace-controlled release;
 * until that is confirmed with the gateway (R1), only the mock implements them.
 */
export interface ChargeRequest {
  orderId: string;
  /** CLP integer, what the buyer pays (ticket + fee). */
  amount: number;
  description: string;
  /** Where the buyer returns after paying (our checkout result page). */
  returnUrl: string;
  /** Idempotency: the same order never creates two charges. */
  idempotencyKey: string;
}

export interface Charge {
  id: string;
  status: "approved" | "rejected" | "pending";
  /** Where to send the buyer to pay (hosted page). Null when the result is immediate (mock). */
  redirectUrl: string | null;
}

export interface PaymentWebhook {
  /** Unique per provider event: the same id is processed once (webhook_events). */
  eventId: string;
  orderId: string;
  chargeId: string;
  type: "payment_approved" | "payment_rejected" | "refund_completed";
  amount: number;
}

export interface PaymentProvider {
  readonly name: "mock" | "mercadopago" | "webpay";
  createCharge(req: ChargeRequest): Promise<Charge>;
  /** Releases held funds to the seller. */
  release(chargeId: string, amount: number, idempotencyKey: string): Promise<{ ok: boolean }>;
  /** Returns funds to the buyer. */
  refund(chargeId: string, amount: number, idempotencyKey: string): Promise<{ ok: boolean }>;
  /** Validates and parses a webhook request; throws when the signature is wrong. */
  parseWebhook(rawBody: string, headers: Headers): Promise<PaymentWebhook>;
}

export class NotImplementedError extends Error {
  constructor(what: string) {
    super(`${what}: pending the payment-provider decision (PLAN R1)`);
  }
}
