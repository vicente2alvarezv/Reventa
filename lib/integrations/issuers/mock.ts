import { createHash } from "node:crypto";
import type { ReissueRequest, TicketIssuerAdapter } from "@/lib/integrations/issuers/types";

export const REISSUE_FAILED_REASON = "La productora no pudo reemitir la entrada: el código original ya había sido usado.";

/** Same code for the same order, always: RVT- plus 9 characters without look-alikes (no 0/O, 1/I). */
export function mockTicketCode(orderId: string): string {
  const alphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
  const hash = createHash("sha256").update(`revent-ticket:${orderId}`).digest();
  let out = "";
  for (let i = 0; i < 9; i++) out += alphabet[hash[i] % alphabet.length];
  return `RVT-${out}`;
}

/**
 * Sandbox issuer: nothing is cancelled or issued anywhere. Deterministic so both outcomes can be
 * tested: `fails(orderId)` decides (never, by default).
 */
export function mockIssuer(fails: (req: ReissueRequest) => boolean = () => false): TicketIssuerAdapter {
  return {
    name: "mock",
    async reissue(req) {
      if (fails(req)) return { ok: false, reason: REISSUE_FAILED_REASON };
      return { ok: true, code: mockTicketCode(req.orderId) };
    },
    async wasCheckedIn() {
      return false;
    },
  };
}
