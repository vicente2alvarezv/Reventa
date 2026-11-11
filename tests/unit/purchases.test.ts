import { describe, expect, it } from "vitest";
import {
  advancePurchase,
  createPurchase,
  DEMO_REISSUE_MS,
  purchaseCode,
  purchaseGroup,
  REJECT_REASON,
  walletSummary,
} from "@/lib/domain/purchases";

const input = {
  listingId: "l-01",
  eventSlug: "fest",
  eventName: "Fest",
  ticketType: "General",
  sellerName: "Camila R.",
  price: 20000,
  holder: "Macarena V.",
};

describe("createPurchase", () => {
  it("holds the payment and computes the total with the service fee", () => {
    const p = createPurchase(input, 1000, "co-1");
    expect(p.status).toBe("retenido");
    expect(p.total).toBe(p.price + p.fee);
    expect(p.code).toBe(purchaseCode("co-1"));
    expect(p.code).toMatch(/^RVT-[0-9A-Z]{7}$/);
  });
});

describe("advancePurchase", () => {
  it("stays held until the demo re-issue time", () => {
    const p = createPurchase({ ...input, outcome: "ok" }, 0, "a");
    expect(advancePurchase(p, DEMO_REISSUE_MS - 1)).toBe(p);
  });
  it("re-issues when the outcome is ok", () => {
    const p = createPurchase({ ...input, outcome: "ok" }, 0, "a");
    expect(advancePurchase(p, DEMO_REISSUE_MS).status).toBe("reemitida");
  });
  it("rejects with a reason when re-issue fails", () => {
    const p = advancePurchase(createPurchase({ ...input, outcome: "falla" }, 0, "a"), DEMO_REISSUE_MS);
    expect(p.status).toBe("rechazada");
    expect(p.reason).toBe(REJECT_REASON);
  });
});

describe("purchaseGroup", () => {
  const ok = advancePurchase(createPurchase({ ...input, outcome: "ok" }, 0, "a"), DEMO_REISSUE_MS);
  it("lists ready tickets as activas until the event is over", () => {
    expect(purchaseGroup(ok, Date.parse("2026-12-01T00:00:00-03:00"), "2026-12-05T21:00:00-03:00")).toBe("activas");
    expect(purchaseGroup(ok, Date.parse("2026-12-07T00:00:00-03:00"), "2026-12-05T21:00:00-03:00")).toBe("pasadas");
  });
  it("lists held and rejected purchases in their own groups", () => {
    expect(purchaseGroup(createPurchase(input, 0, "b"), 1)).toBe("proceso");
    const bad = advancePurchase(createPurchase({ ...input, outcome: "falla" }, 0, "c"), DEMO_REISSUE_MS);
    expect(purchaseGroup(bad, DEMO_REISSUE_MS)).toBe("rechazadas");
  });
});

describe("walletSummary", () => {
  it("credits refunds as available and keeps the rest held", () => {
    const ok = advancePurchase(createPurchase({ ...input, outcome: "ok" }, 0, "a"), DEMO_REISSUE_MS);
    const bad = advancePurchase(createPurchase({ ...input, outcome: "falla" }, 0, "b"), DEMO_REISSUE_MS);
    const w = walletSummary([ok, bad], DEMO_REISSUE_MS);
    expect(w.available).toBe(bad.total);
    expect(w.held).toBe(ok.total);
    expect(w.movements).toHaveLength(3);
    expect(w.movements.reduce((s, m) => s + m.amount, 0)).toBe(-ok.total);
  });
});
