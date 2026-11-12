import { describe, expect, it } from "vitest";
import { mercadoPagoProvider } from "@/lib/integrations/payment/mercadopago";
import { mockOutcome, mockPaymentProvider } from "@/lib/integrations/payment/mock";
import { SIGNATURE_HEADER, sign, verify } from "@/lib/integrations/payment/signature";
import { NotImplementedError } from "@/lib/integrations/payment/types";

const SECRET = "test-secret-123";
const req = { orderId: "5b1f6f2e-2d7c-4c1a-9a43-1d6a3c8e0f11", amount: 70400, description: "Entrada", returnUrl: "https://x/ok", idempotencyKey: "order-1" };

describe("webhook signature", () => {
  it("accepts a fresh signature and rejects tampering, wrong secret and old timestamps", () => {
    const now = 1_800_000_000;
    const body = '{"a":1}';
    const header = sign(body, SECRET, now);
    expect(verify(body, header, SECRET, now + 10)).toBe(true);
    expect(verify('{"a":2}', header, SECRET, now)).toBe(false);
    expect(verify(body, header, "other", now)).toBe(false);
    expect(verify(body, header, SECRET, now + 301)).toBe(false);
    expect(verify(body, null, SECRET, now)).toBe(false);
    expect(verify(body, "t=abc,v1=zz", SECRET, now)).toBe(false);
  });
});

describe("mock payment provider", () => {
  const mock = mockPaymentProvider(SECRET);
  it("approves normal totals and rejects totals ending in 13 pesos", async () => {
    expect(mockOutcome(70400)).toBe("approved");
    expect(mockOutcome(70413)).toBe("rejected");
    expect((await mock.createCharge(req)).status).toBe("approved");
    expect((await mock.createCharge({ ...req, amount: 1013 })).status).toBe("rejected");
  });
  it("same idempotency key → same charge", async () => {
    expect((await mock.createCharge(req)).id).toBe((await mock.createCharge(req)).id);
    expect((await mock.createCharge(req)).id).not.toBe((await mock.createCharge({ ...req, idempotencyKey: "order-2" })).id);
  });
  it("its webhook round-trips through signature check and validation", async () => {
    const charge = await mock.createCharge(req);
    const { body, signature } = mock.webhookFor(req, charge);
    const event = await mock.parseWebhook(body, new Headers({ [SIGNATURE_HEADER]: signature }));
    expect(event).toMatchObject({ orderId: req.orderId, chargeId: charge.id, type: "payment_approved", amount: 70400 });
    await expect(mock.parseWebhook(body, new Headers({ [SIGNATURE_HEADER]: "t=1,v1=00" }))).rejects.toThrow("bad signature");
  });
});

describe("Mercado Pago", () => {
  it("is a documented contract only until R1 is resolved", async () => {
    await expect(mercadoPagoProvider.createCharge(req)).rejects.toBeInstanceOf(NotImplementedError);
  });
});
