import { METHODS, type Method } from "./open-processes-file";

// The citizen view's slices: the whole market, or one sector (2 digits).
export const ALL_SECTORS = "all";
export const isCitizenSlice = (slice: string) => slice === ALL_SECTORS || /^\d{2}$/.test(slice);
export const citizenUrl = (slice: string) => `/api/citizen/${slice}`;

// How many processes had 1, 2, 3, 4, and 5 or more bidders: additive, so towns, departments and the country are sums.
export type Histogram = [one: number, two: number, three: number, four: number, fiveOrMore: number];

export type CitizenSector = { code: string; es: string; en: string };
export type CitizenEntity = { code: string; name: string | null; national: boolean };
// Coordinates are null for a town Divipola does not list: it counts for its department but stays off the map.
// A local process whose town is unknown keeps its department, with no city.
export type CitizenTown = { department: string; city: string | null; latitude: number | null; longitude: number | null };
// town is null for national entities and unknown towns, which count only for the whole country.
export type CitizenCount = { entity: number; town: number | null; year: number; method: Method; bidders: Histogram };

export type CitizenData = {
  updatedAt: string | null;
  sectors: CitizenSector[];
  entities: CitizenEntity[];
  towns: CitizenTown[];
  counts: CitizenCount[];
};

// What the server reads: one row per slice count, with its town spelled out.
export type CitizenCountRecord = {
  entity: string;
  department: string | null;
  city: string | null;
  latitude: number | null;
  longitude: number | null;
  year: number;
  method: Method;
  bidders: Histogram;
};

// The cached file: rows as arrays that point into the lookups, to keep it small.
type SectorRow = [code: string, es: string, en: string];
type EntityRow = [code: string, name: string | null, national: boolean];
type TownRow = [department: string, city: string | null, latitude: number | null, longitude: number | null];
type CountRow = [entity: number, town: number, year: number, method: number, ...bidders: Histogram];

export type CitizenFile = {
  updatedAt: string | null;
  sectors: SectorRow[];
  entities: EntityRow[];
  towns: TownRow[];
  counts: CountRow[];
};

const NO_TOWN = -1;

export function encodeCitizen(
  updatedAt: string | null,
  sectors: CitizenSector[],
  entities: CitizenEntity[],
  counts: CitizenCountRecord[],
): CitizenFile {
  const used = new Set(counts.map((c) => c.entity));
  const entityRows = entities.filter((e) => used.has(e.code));
  const entityIndex = new Map(entityRows.map((e, i) => [e.code, i]));
  const towns: TownRow[] = [];
  const townIndex = new Map<string, number>();
  const townOf = (c: CitizenCountRecord) => {
    if (!c.department) return NO_TOWN;
    const key = `${c.department}|${c.city ?? ""}`;
    if (!townIndex.has(key)) {
      townIndex.set(key, towns.length);
      towns.push([c.department, c.city, c.latitude, c.longitude]);
    }
    return townIndex.get(key)!;
  };
  return {
    updatedAt,
    sectors: sectors.map((s) => [s.code, s.es, s.en]),
    entities: entityRows.map((e) => [e.code, e.name, e.national]),
    counts: counts.flatMap((c) => {
      const entity = entityIndex.get(c.entity);
      if (entity === undefined) return [];
      return [[entity, townOf(c), c.year, METHODS.indexOf(c.method), ...c.bidders] as CountRow];
    }),
    towns,
  };
}

export function decodeCitizen(file: CitizenFile): CitizenData {
  return {
    updatedAt: file.updatedAt,
    sectors: file.sectors.map(([code, es, en]) => ({ code, es, en })),
    entities: file.entities.map(([code, name, national]) => ({ code, name, national })),
    towns: file.towns.map(([department, city, latitude, longitude]) => ({ department, city, latitude, longitude })),
    counts: file.counts.map(([entity, town, year, method, ...bidders]) => ({
      entity,
      town: town === NO_TOWN ? null : town,
      year,
      method: METHODS[method],
      bidders,
    })),
  };
}
