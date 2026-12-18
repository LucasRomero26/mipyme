import { describe, expect, it } from "vitest";
import { bandPositions, findReferencePrice, priceKey, type ReferencePrice, verdictOf } from "./reference-price";

const price = (p25: number, median: number, p75: number, contracts = 20): ReferencePrice => ({ contracts, p25, median, p75 });

describe("findReferencePrice", () => {
  const prices = new Map([
    [priceKey("471318", "minima_cuantia"), price(18, 30, 52)],
    [priceKey("4713", "minima_cuantia"), price(10, 20, 40)],
    [priceKey("4713", "menor_cuantia"), price(100, 200, 300)],
  ]);

  it("uses the category's own figures for its method", () => {
    expect(findReferencePrice(prices, "471318", "minima_cuantia")).toEqual({ price: price(18, 30, 52), family: false });
  });

  it("falls back to the family when the category has too few contracts, and says so", () => {
    expect(findReferencePrice(prices, "471317", "minima_cuantia")).toEqual({ price: price(10, 20, 40), family: true });
    expect(findReferencePrice(prices, "471318", "menor_cuantia")).toEqual({ price: price(100, 200, 300), family: true });
  });

  it("gives insufficient data when the family also falls short", () => {
    expect(findReferencePrice(prices, "471318", "licitacion_publica")).toBeNull();
    expect(findReferencePrice(prices, "721029", "minima_cuantia")).toBeNull();
  });
});

describe("verdictOf", () => {
  it.each([
    [17, "below"],
    [18, "within"],
    [52, "within"],
    [53, "above"],
  ] as const)("calls %d %s the usual range of 18 to 52", (value, verdict) => {
    expect(verdictOf(price(18, 30, 52), value)).toBe(verdict);
  });
});

describe("bandPositions", () => {
  it("leaves room past the high end and places the pin on the same scale", () => {
    const { lo, hi, at } = bandPositions(price(20, 30, 40), 30);
    expect([lo, hi, at].map(Math.round)).toEqual([33, 67, 50]);
  });

  it("keeps the pin on the bar for a value far outside the range", () => {
    expect(bandPositions(price(20, 30, 40), 1).at).toBe(6);
    expect(bandPositions(price(20, 30, 40), 10_000).at).toBe(94);
  });

  it("stops the scale at three times the high end so one huge value can't squeeze the range", () => {
    expect(bandPositions(price(20, 30, 40), 10_000).hi).toBeCloseTo(100 / 3);
  });
});
