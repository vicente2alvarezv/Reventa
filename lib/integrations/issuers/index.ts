import "server-only";
import { mockIssuer } from "@/lib/integrations/issuers/mock";
import { IssuerNotImplementedError, type TicketIssuerAdapter } from "@/lib/integrations/issuers/types";
import { serverEnv } from "@/lib/server-env";

/**
 * Contracts for the real ticketing companies. Expected mapping once there is an agreement:
 *   reissue      → cancel the seller's ticket and issue a new one to `holderName` (nominated tickets
 *                  also need the buyer's RUT), keyed by our order id so a retry never issues twice;
 *   wasCheckedIn → the door-scan status of the new code.
 */
function stub(name: "passline" | "puntoticket" | "ticketmaster"): TicketIssuerAdapter {
  return {
    name,
    reissue: async () => {
      throw new IssuerNotImplementedError(`${name}.reissue`);
    },
    wasCheckedIn: async () => {
      throw new IssuerNotImplementedError(`${name}.wasCheckedIn`);
    },
  };
}

export function ticketIssuer(): TicketIssuerAdapter {
  const which = serverEnv().ISSUER_ADAPTER;
  return which === "mock" ? mockIssuer() : stub(which);
}
