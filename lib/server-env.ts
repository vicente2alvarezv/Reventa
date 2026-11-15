import "server-only";
import { z } from "zod";

/**
 * Server-only secrets and switches, validated once. Nothing here may reach the browser.
 *   AI_MODE                     mock (default) | claude
 *   ANTHROPIC_API_KEY           required when AI_MODE=claude
 *   ANTHROPIC_MODEL_VISION      defaults to claude-opus-5-5
 *   SUPABASE_SERVICE_ROLE_KEY   server writes that bypass RLS (verification results, review queue)
 */
const schema = z.object({
  AI_MODE: z.enum(["mock", "claude"]).default("mock"),
  ANTHROPIC_API_KEY: z.string().optional(),
  ANTHROPIC_MODEL_VISION: z.string().default("claude-opus-5-5"),
  /** Model that words the support assistant's answers when AI_MODE=claude. */
  ANTHROPIC_MODEL_SUPPORT: z.string().default("claude-opus-5-5"),
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  /** Seconds the vision call may take before the ticket falls back to manual review. */
  AI_TIMEOUT_SECONDS: z.coerce.number().int().min(5).max(120).default(45),
  /** mock: nothing is charged (default). A real gateway is wired only after PLAN R1 is resolved. */
  PAYMENTS_PROVIDER: z.enum(["mock", "mercadopago"]).default("mock"),
  /** Signs the payment webhooks. Falls back to a key derived from the service role key. */
  PAYMENTS_WEBHOOK_SECRET: z.string().min(16).optional(),
  /** mock: re-issue is simulated (default). Real ticketing adapters are contracts only. */
  ISSUER_ADAPTER: z.enum(["mock", "passline", "puntoticket", "ticketmaster"]).default("mock"),
  /** Vercel Cron sends it as a bearer token to /api/cron/tareas. */
  CRON_SECRET: z.string().min(16).optional(),
  /** Transactional e-mail (notifications). Without SMTP_HOST nothing is sent. */
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().default(465),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().optional(),
  NEXT_PUBLIC_SITE_URL: z.string().url().default("https://reventa-red.vercel.app"),
});

let cached: z.infer<typeof schema> | null = null;

export function serverEnv() {
  if (!cached) {
    // Newer Supabase projects (and the Vercel integration) may name it SUPABASE_SECRET_KEY.
    const parsed = schema.parse({ ...process.env, SUPABASE_SERVICE_ROLE_KEY: process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_SECRET_KEY || undefined });
    if (parsed.AI_MODE === "claude" && !parsed.ANTHROPIC_API_KEY) {
      throw new Error("AI_MODE=claude needs ANTHROPIC_API_KEY");
    }
    cached = parsed;
  }
  return cached;
}
