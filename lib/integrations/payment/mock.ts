import { createHash } from "node:crypto";
import { z } from "zod";
import { SIGNATURE_HEADER, sign, verify } from "@/lib/integrations/payment/signature";
import type { Charge, ChargeRequest, PaymentProvider, PaymentWebhook } from "@/lib/integrations/payment/types";

/**
 * Sandbox provider: no money moves. Deterministic so demos and tests can show both outcomes:
 * a total ending in 13 pesos is rejected (like a declined card); everything else is approved.
 * It "sends" its webhook by calling the same signed endpoint a real gateway would.
 */
const WebhookSchema = z.object({
  eventId: z.string().min(6).max(100),
  orderId: z.string().uuid(),
  chargeId: z.string().min(6).max(100),
  type: z.enum(["payment_approved", "payment_rejected", "refund_completed"]),
  amount: z.number().int().positive(),
});

export function mockOutcome(amount: number): "approved" | "rejected" {
  return amount % 100 === 13 ? "rejected" : "approved";
}

export function mockPaymentProvider(secret: string): PaymentProvider & { webhookFor(req: ChargeRequest, charge: Charge): { body: string; signature: string } } {
  const chargeId = (key: string) => `mock_ch_${createHash("sha256").update(key).digest("hex").slice(0, 24)}`;
  return {
    name: "mock",
    async createCharge(req) {
      return { id: chargeId(req.idempotencyKey), status: mockOutcome(req.amount), redirectUrl: null };
    },
    async release() {
      return { ok: true };
    },
    async refund() {
      return { ok: true };
    },
    async parseWebhook(rawBody, headers) {
      if (!verify(rawBody, headers.get(SIGNATURE_HEADER), secret)) throw new Error("bad signature");
      return WebhookSchema.parse(JSON.parse(rawBody)) satisfies PaymentWebhook;
    },
    webhookFor(req, charge) {
      const event: PaymentWebhook = {
        eventId: `mock_evt_${charge.id}`,
        orderId: req.orderId,
        chargeId: charge.id,
        type: charge.status === "approved" ? "payment_approved" : "payment_rejected",
        amount: req.amount,
      };
      const body = JSON.stringify(event);
      return { body, signature: sign(body, secret) };
    },
  };
}
