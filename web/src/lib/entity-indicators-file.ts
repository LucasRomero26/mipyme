export const ENTITY_INDICATORS_URL = "/api/entity-indicators";

export type Level = "low" | "some" | "high" | "insufficient";

// From the awarded competitive processes of 2024 to 2026 (glossary: single-bidder share, competition level).
export type Competition = { contracts: number; singleBidder: number; medianBidders: number; level: Level };

export type EntityIndicator = Competition & { code: string };
export type TownIndicator = Competition & { department: string; city: string };

// The cached file the browser downloads: rows as arrays, to keep it small.
type Figures = [contracts: number, singleBidder: number, medianBidders: number, level: Level];
type EntityRow = [code: string, ...Figures];
type TownRow = [department: string, city: string, ...Figures];

export type EntityIndicatorsFile = { updatedAt: string | null; entities: EntityRow[]; towns: TownRow[] };

export type Indicators = { updatedAt: string | null; entities: Map<string, Competition>; towns: TownIndicator[] };

const figures = (c: Competition): Figures => [c.contracts, c.singleBidder, c.medianBidders, c.level];
const competition = ([contracts, singleBidder, medianBidders, level]: Figures): Competition => ({
  contracts,
  singleBidder,
  medianBidders,
  level,
});

export function encodeEntityIndicators(
  updatedAt: string | null,
  entities: EntityIndicator[],
  towns: TownIndicator[],
): EntityIndicatorsFile {
  return {
    updatedAt,
    entities: entities.map((e) => [e.code, ...figures(e)]),
    towns: towns.map((t) => [t.department, t.city, ...figures(t)]),
  };
}

export function decodeEntityIndicators(file: EntityIndicatorsFile): Indicators {
  return {
    updatedAt: file.updatedAt,
    entities: new Map(file.entities.map(([code, ...rest]) => [code, competition(rest)])),
    towns: file.towns.map(([department, city, ...rest]) => ({ department, city, ...competition(rest) })),
  };
}
