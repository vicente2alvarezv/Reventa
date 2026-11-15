import "server-only";
import { createHash } from "node:crypto";
import { mercadoPagoProvider } from "@/lib/integrations/payment/mercadopago";
import { mockPaymentProvider } from "@/lib/integrations/payment/mock";
import { serverEnv } from "@/lib/server-env";

/** Secret that signs our own (mock) webhooks. Never leaves the server. */
export function webhookSecret(): string {
  const env = serverEnv();
  if (env.PAYMENTS_WEBHOOK_SECRET) return env.PAYMENTS_WEBHOOK_SECRET;
  // Derived, so the mock works with no extra configuration and still cannot be forged from outside.
  return createHash("sha256").update(`revent-webhooks:${env.SUPABASE_SERVICE_ROLE_KEY ?? "local-demo"}`).digest("hex");
}

export function paymentProvider() {
  return serverEnv().PAYMENTS_PROVIDER === "mercadopago" ? mercadoPagoProvider : mockPaymentProvider(webhookSecret());
}

export function providerByName(name: string) {
  if (name === "mock") return mockPaymentProvider(webhookSecret());
  if (name === "mercadopago") return mercadoPagoProvider;
  return null;
}
