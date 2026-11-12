import "server-only";
import type { DuplicateSignals, VerificationResult, DeclaredTicket } from "@/lib/domain/verification";
import { decide } from "@/lib/domain/verification";
import type { TicketReading } from "@/lib/domain/ticket-reading";
import { ticketVision } from "@/lib/integrations/ai/ticket-vision";
import { analyzeImage, type ImageSignals } from "@/lib/verification/image";

/** Where duplicates are looked up: the database in production, memory + the browser in the demo. */
export type DuplicateLookup = (codeFingerprint: string | null, phash: string) => Promise<DuplicateSignals>;

export interface PipelineOutput {
  signals: ImageSignals;
  reading: TicketReading | null;
  result: VerificationResult;
  aiMode: "mock" | "claude";
  durationMs: number;
}

/**
 * Runs every check on one uploaded ticket image and returns the decision (PLAN §5.3):
 * QR + fingerprint → duplicates → vision reading → rules. The vision call runs in parallel with
 * the duplicate lookup; together they are the slow part (a few seconds with Claude).
 */
export async function runVerification(image: Buffer, declared: DeclaredTicket, lookup: DuplicateLookup): Promise<PipelineOutput> {
  const started = performance.now();
  const signals = await analyzeImage(image);
  const vision = ticketVision();
  const [duplicates, reading] = await Promise.all([
    lookup(signals.codeFingerprint, signals.phash),
    vision.read({
      image: signals.clean,
      mime: signals.cleanMime,
      hint: { eventName: declared.eventName, eventStartsAt: declared.eventStartsAt, ticketTypeName: declared.ticketTypeName, codePayload: signals.codePayload },
    }),
  ]);
  const result = decide({ declared, codeFound: signals.codePayload !== null, duplicates, reading, image: { width: signals.width, height: signals.height } });
  return { signals, reading, result, aiMode: vision.mode, durationMs: Math.round(performance.now() - started) };
}
