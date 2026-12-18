import type { Competition, Level } from "./entity-indicators-file";
import type { Method } from "./open-processes-file";
import { priceKey, type ReferencePrice } from "./reference-price";

export const sectorIndicatorsUrl = (sector: string) => `/api/sector-indicators/${sector}`;

// One category's competition nationwide, from the awarded competitive processes of 2024 to 2026.
export type CategoryIndicator = Competition & { category: string };

type CategoryRow = [category: string, contracts: number, singleBidder: number, medianBidders: number | null, level: Level];

// A category's or a family's reference price for one procurement method, from the same awarded processes.
export type PriceIndicator = ReferencePrice & { code: string; method: Method };

type PriceRow = [code: string, method: Method, contracts: number, p25: number, median: number, p75: number];

// The companies that won the most contracts of a family with an entity, most first, and how many each won.
export type FrequentWinners = { contracts: number; winners: [company: string, won: number][] };

export type WinnersIndicator = FrequentWinners & { entity: string; family: string };

type WinnersRow = [entity: string, family: string, contracts: number, winners: [company: string, won: number][]];

export const winnersKey = (entity: string, family: string) => `${entity} ${family}`;

// The cached file for one sector, the first two digits of its categories' codes.
export type SectorIndicatorsFile = {
  updatedAt: string | null;
  categories: CategoryRow[];
  prices: PriceRow[];
  winners: WinnersRow[];
};

export type SectorIndicators = {
  updatedAt: string | null;
  categories: Map<string, Competition>;
  // Keyed by priceKey.
  prices: Map<string, ReferencePrice>;
  // Keyed by winnersKey.
  winners: Map<string, FrequentWinners>;
};

export function encodeSectorIndicators(
  updatedAt: string | null,
  categories: CategoryIndicator[],
  prices: PriceIndicator[],
  winners: WinnersIndicator[],
): SectorIndicatorsFile {
  return {
    updatedAt,
    categories: categories.map((c) => [c.category, c.contracts, c.singleBidder, c.medianBidders, c.level]),
    prices: prices.map((p) => [p.code, p.method, p.contracts, p.p25, p.median, p.p75]),
    winners: winners.map((w) => [w.entity, w.family, w.contracts, w.winners]),
  };
}

export function decodeSectorIndicators(file: SectorIndicatorsFile): SectorIndicators {
  return {
    updatedAt: file.updatedAt,
    categories: new Map(
      file.categories.map(([category, contracts, singleBidder, medianBidders, level]) => [
        category,
        { contracts, singleBidder, medianBidders, level },
      ]),
    ),
    prices: new Map(
      // A file cached before prices and winners were added has neither.
      (file.prices ?? []).map(([code, method, contracts, p25, median, p75]) => [
        priceKey(code, method),
        { contracts, p25, median, p75 },
      ]),
    ),
    winners: new Map(
      (file.winners ?? []).map(([entity, family, contracts, winners]) => [winnersKey(entity, family), { contracts, winners }]),
    ),
  };
}
