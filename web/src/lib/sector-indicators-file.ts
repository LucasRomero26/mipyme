import type { Competition, Level } from "./entity-indicators-file";

export const sectorIndicatorsUrl = (sector: string) => `/api/sector-indicators/${sector}`;

// One category's competition nationwide, from the awarded competitive processes of 2024 to 2026.
export type CategoryIndicator = Competition & { category: string };

type CategoryRow = [category: string, contracts: number, singleBidder: number, medianBidders: number | null, level: Level];

// The cached file for one sector, the first two digits of its categories' codes.
export type SectorIndicatorsFile = { updatedAt: string | null; categories: CategoryRow[] };

export type SectorIndicators = { updatedAt: string | null; categories: Map<string, Competition> };

export function encodeSectorIndicators(updatedAt: string | null, categories: CategoryIndicator[]): SectorIndicatorsFile {
  return {
    updatedAt,
    categories: categories.map((c) => [c.category, c.contracts, c.singleBidder, c.medianBidders, c.level]),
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
  };
}
