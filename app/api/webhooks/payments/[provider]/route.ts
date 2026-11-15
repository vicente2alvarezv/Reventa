import { adminClient } from "@/lib/db/server";
import { ticketIssuer } from "@/lib/integrations/issuers";
import { providerByName } from "@/lib/integrations/payment";
import { processPaymentWebhook } from "@/lib/payments/process";

/**
 * Payment gateway → Revent. The signature is checked by the provider adapter, each event is
 * processed once, and the order moves only through transition_escrow().
 */
export async function POST(request: Request, { params }: RouteContext<"/api/webhooks/payments/[provider]">) {
  const { provider: name } = await params;
  const provider = providerByName(name);
  const db = adminClient();
  if (!provider || !db) return Response.json({ error: "no_disponible" }, { status: 404 });
  const raw = await request.text();
  if (raw.length > 100_000) return Response.json({ error: "muy_grande" }, { status: 413 });
  const result = await processPaymentWebhook(db, provider, ticketIssuer(), raw, request.headers);
  if (!result.ok) return Response.json({ error: result.error }, { status: result.status });
  return Response.json({ ok: true, duplicate: result.duplicate });
}
