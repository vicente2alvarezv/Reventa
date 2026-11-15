import "server-only";
import type { HolderRow } from "@/app/organizador/actions";
import type { OrganizerEvent } from "@/components/organizer-panel";
import { seedUuid } from "@/lib/data/ids";
import { events, listings, organizers } from "@/lib/data/seed";
import { sales } from "@/lib/data/seed-history";
import { mockTicketCode } from "@/lib/integrations/issuers/mock";

/**
 * The panel a production company would see, built from the demo catalog so anyone can look at it
 * without an account. Every person and figure in it is fictional and the page labels it "Ejemplo".
 */
const NAMES = ["Catalina M.", "Diego F.", "Antonia S.", "Matías R.", "Isidora V.", "Tomás A.", "Florencia C.", "Benjamín L.", "Josefa P.", "Vicente G.", "Emilia T.", "Agustín B."];

export function exampleOrganizerPanel(): { name: string; events: OrganizerEvent[] } {
  const demo = organizers
    .map((o) => ({ o, evs: events.filter((e) => e.organizerId === o.id && !e.real) }))
    .sort((a, b) => b.evs.length - a.evs.length)[0];
  const rows: OrganizerEvent[] = demo.evs
    .sort((a, b) => a.startsAt.localeCompare(b.startsAt))
    .slice(0, 4)
    .map((e, index) => {
      const active = listings.filter((l) => l.eventId === e.id);
      const past = sales.filter((s) => s.eventName === e.name);
      // Example figures: a few completed resales per listing still on sale, always the same.
      const sold = past.length + active.length * 2 + 3 + index;
      const avg = active.length ? Math.round(active.reduce((s, l) => s + l.price, 0) / active.length / 10) * 10 : null;
      const official = Math.min(...e.ticketTypes.map((t) => t.officialPrice));
      const holders: HolderRow[] = Array.from({ length: Math.min(sold, NAMES.length) }, (_, i) => {
        const type = e.ticketTypes[i % e.ticketTypes.length];
        return {
          holder: NAMES[(i + index * 3) % NAMES.length],
          ticket_type: type.name,
          code: mockTicketCode(`${e.id}-${i}`),
          channel: e.allied ? "Reemisión oficial" : "Pago protegido",
          status: e.allied ? "reissued" : "transferred",
          at: new Date(Date.parse(e.startsAt) - (i + 2) * 86_400_000 * 3).toISOString(),
        };
      });
      return {
        eventId: seedUuid(e.id),
        slug: e.slug,
        name: e.name,
        startsAt: e.startsAt,
        directDeal: false,
        capPct: e.capPct,
        resaleEnabled: e.resaleEnabled,
        officialFrom: official,
        published: active.length,
        priceAvg: avg,
        priceMin: active.length ? Math.min(...active.map((l) => l.price)) : null,
        sold,
        volume: sold * (avg ?? official),
        reserved: 0,
        waiting: 4 + index * 3,
        disputes: 0,
        regulated: e.regulated === "ley_19327",
        sampleHolders: holders,
      };
    });
  return { name: demo.o.name, events: rows };
}
