import type { Decision, VerificationStep } from "@/lib/domain/verification";

/** What the publish action returns to the browser. Safe to send: no file, no raw model output. */
export type PublishResult =
  | { ok: false; error: string; field?: "precio" | "archivo" | "cuenta" | "evento" }
  | {
      ok: true;
      mode: "demo" | "real";
      decision: Decision;
      headline: string;
      reasons: string[];
      steps: VerificationStep[];
      eventSlug: string;
      eventName: string;
      ticketType: string;
      price: number;
      /** Real listing id when published with Supabase. */
      listingId: string | null;
      /** Demo only: kept in the browser so the same ticket cannot be listed twice from it. */
      codeFingerprint: string | null;
      phash: string;
      durationMs: number;
    };

/** Demo only: what this browser already published, sent so duplicates are caught without a database. */
export interface OwnFingerprint {
  codeFingerprint: string | null;
  phash: string;
}
