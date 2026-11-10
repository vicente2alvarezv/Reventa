import { describe, expect, it } from "vitest";
import { events, listings, sellers } from "@/lib/data/seed";
import { isWithinCap } from "@/lib/domain/pricing";
import { normalize } from "@/lib/domain/search";

describe("seed integrity", () => {
  it("every listing respects its event cap", () => {
    for (const l of listings) {
      const ev = events.find((e) => e.id === l.eventId)!;
      expect(isWithinCap(l.price, l.paidPrice, ev.capPct), l.id).toBe(true);
    }
  });
  it("every listing points to an existing ticket type and seller", () => {
    for (const l of listings) {
      const ev = events.find((e) => e.id === l.eventId);
      expect(ev?.ticketTypes.some((t) => t.id === l.ticketTypeId), l.id).toBe(true);
      expect(sellers.some((s) => s.id === l.sellerId), l.id).toBe(true);
    }
  });
  it("slugs are unique", () => {
    expect(new Set(events.map((e) => e.slug)).size).toBe(events.length);
  });
});

describe("normalize", () => {
  it("strips accents and case", () => {
    expect(normalize("  Concepción ÑUÑOA ")).toBe("concepcion nunoa");
  });
});
