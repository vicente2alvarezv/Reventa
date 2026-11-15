"use server";

import { headers } from "next/headers";
import { z } from "zod";
import type { SupportReply } from "@/lib/domain/support";
import { supportAnswer } from "@/lib/integrations/ai/support";
import { allow } from "@/lib/rate-limit";

const Input = z.object({
  question: z.string().trim().min(2).max(500),
  history: z.array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(1500) })).max(12),
});

export type AskResult = { ok: true; reply: SupportReply } | { ok: false; error: string };

/** One question to the support assistant. Limited per visitor so nobody can run up a bill. */
export async function askSupport(input: z.input<typeof Input>): Promise<AskResult> {
  const parsed = Input.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Escribe tu pregunta en una o dos frases (hasta 500 caracteres)." };
  const ip = (await headers()).get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
  if (!allow(`ayuda:${ip}`, 12, 10 * 60_000)) return { ok: false, error: "Hiciste muchas preguntas seguidas. Espera unos minutos y vuelve a intentar." };
  return { ok: true, reply: await supportAnswer(parsed.data.question, parsed.data.history) };
}
