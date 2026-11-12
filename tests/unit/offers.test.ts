import { describe, expect, it } from "vitest";
import {
  acceptCounter,
  applySellerAnswer,
  createOffer,
  expire,
  maxOffer,
  minOffer,
  offerErrorMessage,
  offerTotal,
  parseClp,
  PAY_WINDOW_MS,
  SELLER_RESPONSE_MS,
  simulatedSellerAnswer,
  validateOffer,
  withdraw,
} from "@/lib/domain/offers";

const base = {
  listingId: "l-05",
  eventSlug: "x",
  eventName: "X",
  ticketType: "General",
  sellerName: "Camila R.",
  listingPrice: 20000,
  amount: 18000,
};

describe("validateOffer", () => {
  it("accepts integer amounts between the minimum and the listing price", () => {
    expect(validateOffer(18000, 20000)).toBeNull();
    expect(validateOffer(6000, 20000)).toBeNull(); // exactly 30%
    expect(validateOffer(25000, 20000)).toBeNull(); // no maximum
  });
  it("rejects too low and non-integers", () => {
    expect(validateOffer(5900, 20000)).toBe("muy_bajo");
    expect(validateOffer(15000.5, 20000)).toBe("no_entero");
    expect(validateOffer(NaN, 20000)).toBe("no_entero");
  });
  it("football (Ley 19.327): never above the official price", () => {
    const max = maxOffer(true, 20000);
    expect(max).toBe(20000);
    expect(validateOffer(20000, 18000, max)).toBeNull();
    expect(validateOffer(20010, 18000, max)).toBe("sobre_maximo");
    expect(offerErrorMessage("sobre_maximo", 18000, (n) => `$${n}`, max)).toContain("$20000");
  });
  it("other events have no maximum", () => {
    expect(maxOffer(false, 20000)).toBeNull();
    expect(validateOffer(99000, 20000, maxOffer(false, 20000))).toBeNull();
  });
  it("minimum rounds up to $100", () => {
    expect(minOffer(16500)).toBe(5000);
  });
});

describe("parseClp", () => {
  it("reads Chilean formats", () => {
    expect(parseClp("16.500")).toBe(16500);
    expect(parseClp("$ 16500")).toBe(16500);
    expect(Number.isNaN(parseClp(""))).toBe(true);
  });
});

describe("offerTotal", () => {
  it("adds the same service fee as a purchase", () => {
    expect(offerTotal(15000)).toEqual({ price: 15000, fee: 2990, total: 17990 });
  });
});

describe("simulated seller", () => {
  it("accepts, counters or rejects by ratio", () => {
    expect(simulatedSellerAnswer(17000, 20000, 1).status).toBe("aceptada");
    expect(simulatedSellerAnswer(15000, 20000, 1)).toEqual({ status: "contraoferta", counterAmount: 17500 });
    expect(simulatedSellerAnswer(12000, 20000, 1).status).toBe("rechazada");
    expect(simulatedSellerAnswer(15000, 20000, 2).status).toBe("rechazada"); // max rounds reached
  });
});

describe("offer lifecycle", () => {
  const t0 = 1_000_000;
  it("pending → accepted gives 15 minutes to pay", () => {
    const o = applySellerAnswer(createOffer(base, t0, "o1"), t0 + 1);
    expect(o.status).toBe("aceptada");
    expect(o.expiresAt).toBe(t0 + 1 + PAY_WINDOW_MS);
  });
  it("counter → buyer accepts at the counter amount", () => {
    const c = applySellerAnswer(createOffer({ ...base, amount: 15000 }, t0, "o2"), t0 + 1);
    expect(c.status).toBe("contraoferta");
    const a = acceptCounter(c, t0 + 2);
    expect(a).toMatchObject({ status: "aceptada", amount: 17500, rounds: 2 });
  });
  it("expires when the seller does not answer in time", () => {
    const o = createOffer(base, t0, "o3");
    expect(expire(o, t0 + SELLER_RESPONSE_MS + 1).status).toBe("vencida");
    expect(expire(o, t0 + 10).status).toBe("pendiente");
  });
  it("only open offers can be withdrawn", () => {
    const o = createOffer(base, t0, "o4");
    expect(withdraw(o, t0 + 1).status).toBe("retirada");
    const accepted = applySellerAnswer(o, t0 + 1);
    expect(withdraw(accepted, t0 + 2).status).toBe("aceptada");
  });
});
