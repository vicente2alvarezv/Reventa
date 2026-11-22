import { describe, expect, it } from "vitest";
import {
  diffVsOfficial,
  fairness,
  formatCLP,
  isWithinCap,
  priceBreakdown,
  priceCap,
  serviceFee,
  suggestPrice,
} from "@/lib/domain/pricing";

describe("serviceFee", () => {
  it("applies percent fee rounded up to $10", () => {
    expect(serviceFee(64000, { model: "percent", pct: 10 })).toBe(6400);
    expect(serviceFee(19990, { model: "percent", pct: 12 })).toBe(2400); // 2398.8 → 2400
    expect(serviceFee(15001, { model: "percent", pct: 10 })).toBe(1510);
  });
  it("default: $2.990 or 8%, whichever is larger — no jump at any price", () => {
    expect(serviceFee(12000)).toBe(2990);
    expect(serviceFee(25500)).toBe(2990); // a $25.000 party ticket
    expect(serviceFee(37370)).toBe(2990);
    expect(serviceFee(37380)).toBe(3000); // 8% = 2990.4 → rounded up to $3.000
    expect(serviceFee(64000)).toBe(5120);
    expect(serviceFee(189000)).toBe(15120);
    // Continuity: one more peso never adds more than $10 + 8% of it.
    for (let p = 30000; p < 60000; p += 10) expect(serviceFee(p + 10) - serviceFee(p)).toBeLessThanOrEqual(10);
  });
  it("applies fixed fee regardless of price", () => {
    expect(serviceFee(15000, { model: "fixed", amount: 2990 })).toBe(2990);
    expect(serviceFee(250000, { model: "fixed", amount: 2990 })).toBe(2990);
  });
  it("rejects non-integer or negative amounts", () => {
    expect(() => serviceFee(100.5)).toThrow();
    expect(() => serviceFee(-1)).toThrow();
    expect(() => serviceFee(1000, { model: "percent", pct: 101 })).toThrow();
  });
});

describe("priceBreakdown", () => {
  it("total is always price + fee", () => {
    const b = priceBreakdown(42000);
    expect(b).toEqual({ price: 42000, fee: 3360, total: 45360 });
  });
});

describe("priceCap", () => {
  it("defaults to paid + 10%, floored to $10", () => {
    expect(priceCap(64000)).toBe(70400);
    expect(priceCap(19990)).toBe(21980); // 21989 → 21980
  });
  it("respects organizer cap", () => {
    expect(priceCap(50000, 0)).toBe(50000);
    expect(priceCap(50000, 25)).toBe(62500);
  });
  it("isWithinCap", () => {
    expect(isWithinCap(70400, 64000)).toBe(true);
    expect(isWithinCap(70410, 64000)).toBe(false);
  });
});

describe("fairness", () => {
  it("classifies against official price", () => {
    expect(fairness(50000, 64000)).toBe("bajo");
    expect(fairness(64000, 64000)).toBe("en_rango");
    expect(fairness(70400, 64000)).toBe("en_rango"); // exactly 110%
    expect(fairness(70500, 64000)).toBe("sobre");
  });
  it("diffVsOfficial is signed percent", () => {
    expect(diffVsOfficial(48000, 64000)).toBe(-25);
    expect(diffVsOfficial(72000, 64000)).toBe(13);
  });
});

describe("suggestPrice", () => {
  const base = { officialPrice: 40000, paidPrice: 44000, activePrices: [], daysToEvent: 30, soldOut: false };
  it("anchors on official price without market data", () => {
    const s = suggestPrice(base);
    expect(s.recommended).toBe(40000);
    expect(s.cap).toBe(48400);
    expect(s.min).toBeLessThanOrEqual(s.recommended);
    expect(s.max).toBeGreaterThanOrEqual(s.recommended);
  });
  it("never exceeds the cap even when sold out with high market", () => {
    const s = suggestPrice({ ...base, activePrices: [90000, 95000], soldOut: true });
    expect(s.recommended).toBeLessThanOrEqual(s.cap);
    expect(s.max).toBeLessThanOrEqual(s.cap);
  });
  it("regulated events never suggest above the official price, even sold out", () => {
    const s = suggestPrice({ ...base, regulated: true, activePrices: [40000], soldOut: true });
    expect(s.cap).toBe(40000);
    expect(s.recommended).toBeLessThanOrEqual(40000);
    expect(s.max).toBeLessThanOrEqual(40000);
  });
  it("discounts close to the date with high supply", () => {
    const far = suggestPrice({ ...base, activePrices: [40000, 40000, 40000] });
    const near = suggestPrice({ ...base, activePrices: [40000, 40000, 40000], daysToEvent: 2 });
    expect(near.recommended).toBeLessThan(far.recommended);
  });
});

describe("formatCLP", () => {
  it("formats Chilean pesos without decimals", () => {
    expect(formatCLP(46200).replace(/\s/g, "")).toBe("$46.200");
  });
});

import { effectiveCap } from "@/lib/domain/pricing";

describe("effectiveCap", () => {
  it("regulated events (Ley 19.327) are capped at the official price", () => {
    expect(effectiveCap(28000, 10, 25000, true)).toBe(25000);
    expect(effectiveCap(28000, 10, 25000, false)).toBe(30800);
  });
});
