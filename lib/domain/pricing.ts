/**
 * Pricing rules. Pure functions, CLP integers only.
 * The buyer-facing number is always the total (ticket price + service fee).
 */

export type FeeConfig =
  | { model: "percent"; pct: number }
  | { model: "fixed"; amount: number }
  /** The larger of a fixed floor and a percentage: fixed for cheap tickets, proportional above. */
  | { model: "floor"; min: number; pct: number };

/**
 * Service fee (decided 12-nov-2026, see docs/tarifa.md): $2.990, or 8% when that is more.
 * Up to ~$37.375 every ticket pays the same $2.990; above, 8%. Continuous: no price where
 * a few pesos more on the ticket jumps the fee. Mirrored in SQL by public.service_fee().
 */
export const DEFAULT_FEE: FeeConfig = { model: "floor", min: 2990, pct: 8 };
export const DEFAULT_CAP_PCT = 10;

export type FairnessLevel = "bajo" | "en_rango" | "sobre";

export interface FairnessThresholds {
  /** Ratio below which the price is considered low (e.g. 0.95). */
  low: number;
  /** Ratio above which the price is considered over official (e.g. 1.10). */
  high: number;
}

export const DEFAULT_FAIRNESS: FairnessThresholds = { low: 0.95, high: 1.1 };

function assertClp(value: number, name: string): void {
  if (!Number.isInteger(value) || value < 0) {
    throw new RangeError(`${name} must be a non-negative integer CLP amount`);
  }
}

/** Fees are rounded up to the next $10 so totals read cleanly. */
export function serviceFee(price: number, fee: FeeConfig = DEFAULT_FEE): number {
  assertClp(price, "price");
  if (fee.model === "fixed") {
    assertClp(fee.amount, "fee.amount");
    return fee.amount;
  }
  if (fee.pct < 0 || fee.pct > 100) throw new RangeError("fee.pct out of range");
  const pct = Math.ceil((price * fee.pct) / 100 / 10) * 10;
  if (fee.model === "floor") {
    assertClp(fee.min, "fee.min");
    return Math.max(fee.min, pct);
  }
  return pct;
}

export interface PriceBreakdown {
  price: number;
  fee: number;
  total: number;
}

export function priceBreakdown(price: number, fee: FeeConfig = DEFAULT_FEE): PriceBreakdown {
  const f = serviceFee(price, fee);
  return { price, fee: f, total: price + f };
}

/** Maximum price a seller may ask: what they paid plus capPct, rounded down to $10. */
export function priceCap(paidPrice: number, capPct: number = DEFAULT_CAP_PCT): number {
  assertClp(paidPrice, "paidPrice");
  if (capPct < 0) throw new RangeError("capPct must be >= 0");
  const raw = paidPrice * (1 + capPct / 100);
  return Math.floor(Math.round(raw) / 10) * 10;
}

/**
 * Cap that actually applies to a listing. Regulated events (professional football,
 * Ley 19.327) can never be resold above the official price, whatever was paid.
 */
export function effectiveCap(paidPrice: number, capPct: number, officialPrice: number, regulated = false): number {
  const cap = priceCap(paidPrice, capPct);
  return regulated ? Math.min(cap, officialPrice) : cap;
}

export function isWithinCap(price: number, paidPrice: number, capPct = DEFAULT_CAP_PCT): boolean {
  return price <= priceCap(paidPrice, capPct);
}

/** Compares the seller's asking price (not the total) against the official face value. */
export function fairness(
  price: number,
  officialPrice: number,
  t: FairnessThresholds = DEFAULT_FAIRNESS,
): FairnessLevel {
  assertClp(price, "price");
  if (officialPrice <= 0) throw new RangeError("officialPrice must be > 0");
  const ratio = price / officialPrice;
  if (ratio < t.low) return "bajo";
  if (ratio > t.high) return "sobre";
  return "en_rango";
}

/** Signed percentage difference vs official, rounded to an integer. */
export function diffVsOfficial(price: number, officialPrice: number): number {
  return Math.round(((price - officialPrice) / officialPrice) * 100);
}

export interface SuggestionInput {
  officialPrice: number;
  paidPrice: number;
  capPct?: number;
  /** Asking prices of other active listings for the same ticket type. */
  activePrices: number[];
  daysToEvent: number;
  soldOut: boolean;
  /** Ley 19.327 events: the suggestion can never exceed the official price. */
  regulated?: boolean;
}

export interface PriceSuggestion {
  min: number;
  max: number;
  recommended: number;
  cap: number;
  reason: string;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : Math.round((s[mid - 1] + s[mid]) / 2);
}

const round100 = (n: number) => Math.round(n / 100) * 100;

/**
 * Suggests a price range. Anchors on the official price, nudges towards the
 * market median, discounts when the event is close and supply is high, and
 * never exceeds the cap.
 */
export function suggestPrice(input: SuggestionInput): PriceSuggestion {
  const cap = effectiveCap(input.paidPrice, input.capPct ?? DEFAULT_CAP_PCT, input.officialPrice, input.regulated ?? false);
  const market = median(input.activePrices);
  let anchor = input.officialPrice;
  let reason = "Basado en el precio oficial.";

  if (market !== null) {
    anchor = Math.round((input.officialPrice + market) / 2);
    reason = "Basado en el precio oficial y en las otras entradas publicadas.";
  }
  if (input.soldOut) {
    anchor = Math.round(anchor * 1.05);
    reason = "El evento está agotado, así que hay más demanda.";
  } else if (input.daysToEvent <= 3 && input.activePrices.length >= 3) {
    anchor = Math.round(anchor * 0.9);
    reason = "Faltan pocos días y hay varias entradas a la venta: un precio más bajo se vende antes.";
  }

  const recommended = Math.min(round100(anchor), cap);
  const min = Math.min(round100(recommended * 0.9), cap);
  const max = Math.min(round100(recommended * 1.05), cap);
  return { min, max, recommended, cap, reason };
}

const clp = new Intl.NumberFormat("es-CL", {
  style: "currency",
  currency: "CLP",
  maximumFractionDigits: 0,
});

export function formatCLP(amount: number): string {
  return clp.format(amount);
}
