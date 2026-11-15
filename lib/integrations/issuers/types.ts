/**
 * Ticketing-company contract (PLAN R2). "Official re-issue" means the ticketing company cancels the
 * seller's code and issues a new one in the buyer's name. No Chilean ticketing company exposes a
 * public API for that today, so only the mock implements it; the real adapters are contracts that
 * throw until there is a signed agreement. We never guess their endpoints.
 */
export interface ReissueRequest {
  orderId: string;
  eventSlug: string;
  holderName: string;
  /** Idempotency: the same order is never re-issued twice. */
  idempotencyKey: string;
}

export type ReissueResult = { ok: true; code: string } | { ok: false; reason: string };

export interface TicketIssuerAdapter {
  readonly name: "mock" | "passline" | "puntoticket" | "ticketmaster";
  /** Cancels the original ticket and issues a new one in the buyer's name. */
  reissue(req: ReissueRequest): Promise<ReissueResult>;
  /** Whether the ticket was scanned at the door (releases the payment). */
  wasCheckedIn(code: string): Promise<boolean>;
}

export class IssuerNotImplementedError extends Error {
  constructor(what: string) {
    super(`${what}: needs an agreement with the ticketing company (PLAN R2)`);
  }
}
