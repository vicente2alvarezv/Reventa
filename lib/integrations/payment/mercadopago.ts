import { NotImplementedError, type PaymentProvider } from "@/lib/integrations/payment/types";

/**
 * Mercado Pago Chile — contract only (PLAN R1). Split 1:1 sends the money straight to the seller,
 * which is not escrow, so nothing here is wired until Mercado Pago confirms marketplace-controlled
 * release for Chile (or another gateway with custody is chosen). We do not guess its API.
 *
 * Expected mapping once confirmed:
 *   createCharge → Checkout Pro preference with marketplace_fee, external_reference = orderId,
 *                  notification_url = /api/webhooks/payments/mercadopago
 *   release      → controlled release of the held payment to the seller's account
 *   refund       → full refund of the payment (the platform's fee included)
 *   parseWebhook → validate x-signature (HMAC with the app's secret), then fetch the payment by id
 */
export const mercadoPagoProvider: PaymentProvider = {
  name: "mercadopago",
  createCharge: async () => {
    throw new NotImplementedError("mercadopago.createCharge");
  },
  release: async () => {
    throw new NotImplementedError("mercadopago.release");
  },
  refund: async () => {
    throw new NotImplementedError("mercadopago.refund");
  },
  parseWebhook: async () => {
    throw new NotImplementedError("mercadopago.parseWebhook");
  },
};
