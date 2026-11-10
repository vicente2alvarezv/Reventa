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

import { reviews, sales } from "@/lib/data/seed-history";
import { sellerStats } from "@/lib/domain/reputation";

describe("seller history", () => {
  it("each seller has exactly completedSales public sales", () => {
    for (const s of sellers) expect(sales.filter((x) => x.sellerId === s.id).length, s.id).toBe(s.completedSales);
  });
  it("every review points to a real sale of the same seller", () => {
    for (const r of reviews) expect(sales.some((x) => x.id === r.saleId && x.sellerId === r.sellerId), r.id).toBe(true);
  });
  it("public history never exposes a full date", () => {
    for (const x of [...sales, ...reviews]) expect(x.month).toMatch(/^\d{4}-\d{2}$/);
  });
});

describe("sellerStats", () => {
  it("averages ratings with one decimal and computes fair-price share", () => {
    const st = sellerStats(
      [
        { id: "a", sellerId: "x", saleId: "1", buyerName: "A", rating: 5, comment: "", eventName: "E", month: "2026-01" },
        { id: "b", sellerId: "x", saleId: "2", buyerName: "B", rating: 4, comment: "", eventName: "E", month: "2026-01" },
        { id: "c", sellerId: "x", saleId: "3", buyerName: "C", rating: 4, comment: "", eventName: "E", month: "2026-01" },
      ],
      [
        { id: "1", sellerId: "x", eventName: "E", ticketType: "G", city: "S", month: "2026-01", price: 100, officialPrice: 100 },
        { id: "2", sellerId: "x", eventName: "E", ticketType: "G", city: "S", month: "2026-01", price: 120, officialPrice: 100 },
      ],
    );
    expect(st.ratingAvg).toBe(4.3);
    expect(st.ratingCounts[4]).toBe(2);
    expect(st.fairShare).toBe(0.5);
  });
  it("returns nulls when there is no history", () => {
    expect(sellerStats([], [])).toMatchObject({ ratingAvg: null, reviewCount: 0, fairShare: null });
  });
});
