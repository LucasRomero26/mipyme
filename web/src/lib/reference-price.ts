import type { Method } from "./open-processes-file";

// The awarded values behind a reference price: the median and the usual range (25th to 75th percentile).
export type ReferencePrice = { contracts: number; p25: number; median: number; p75: number };

export type Verdict = "below" | "within" | "above";

// A category (6 digits) or a family (4 digits) with its procurement method.
export const priceKey = (code: string, method: Method) => `${code} ${method}`;

// The ETL only gives figures with enough contracts, so a missing category falls back to its family, then to nothing.
export function findReferencePrice(
  prices: Map<string, ReferencePrice>,
  category: string,
  method: Method,
): { price: ReferencePrice; family: boolean } | null {
  const own = prices.get(priceKey(category, method));
  if (own) return { price: own, family: false };
  const family = prices.get(priceKey(category.slice(0, 4), method));
  return family ? { price: family, family: true } : null;
}

export function verdictOf(price: ReferencePrice, value: number): Verdict {
  return value < price.p25 ? "below" : value > price.p75 ? "above" : "within";
}

// Percentages of the bar's width. The scale reaches past the high end so the "high" zone shows, up to three times it.
export function bandPositions(price: ReferencePrice, value: number): { lo: number; hi: number; at: number } {
  const max = Math.min(Math.max(price.p75 * 1.5, value * 1.12), price.p75 * 3);
  const share = (v: number) => (v / max) * 100;
  return { lo: share(price.p25), hi: share(price.p75), at: Math.min(Math.max(share(value), 6), 94) };
}
