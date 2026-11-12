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
  SUPABASE_SERVICE_ROLE_KEY: z.string().optional(),
  /** Seconds the vision call may take before the ticket falls back to manual review. */
  AI_TIMEOUT_SECONDS: z.coerce.number().int().min(5).max(120).default(45),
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
