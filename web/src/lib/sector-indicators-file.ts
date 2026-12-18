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

// The cached file for one sector, the first two digits of its categories' codes.
export type SectorIndicatorsFile = { updatedAt: string | null; categories: CategoryRow[]; prices: PriceRow[] };

export type SectorIndicators = {
  updatedAt: string | null;
  categories: Map<string, Competition>;
  // Keyed by priceKey.
  prices: Map<string, ReferencePrice>;
};

export function encodeSectorIndicators(
  updatedAt: string | null,
  categories: CategoryIndicator[],
  prices: PriceIndicator[],
): SectorIndicatorsFile {
  return {
    updatedAt,
    categories: categories.map((c) => [c.category, c.contracts, c.singleBidder, c.medianBidders, c.level]),
    prices: prices.map((p) => [p.code, p.method, p.contracts, p.p25, p.median, p.p75]),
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
      // A file cached before prices were added has none.
      (file.prices ?? []).map(([code, method, contracts, p25, median, p75]) => [
        priceKey(code, method),
        { contracts, p25, median, p75 },
      ]),
    ),
  };
}
