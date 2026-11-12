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
    expect(serviceFee(64000)).toBe(6400);
    expect(serviceFee(19990, { model: "percent", pct: 12 })).toBe(2400); // 2398.8 → 2400
    expect(serviceFee(15001)).toBe(1510);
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
    expect(b).toEqual({ price: 42000, fee: 4200, total: 46200 });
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
