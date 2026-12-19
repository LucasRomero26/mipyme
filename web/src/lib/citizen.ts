import type { CitizenData, Histogram } from "./citizen-file";
import { DEPARTMENTS } from "./departments";
import { METHODS, type Method } from "./open-processes-file";

// Fewer contracts than this give no share (glossary: insufficient data).
export const MIN_CONTRACTS = 5;
// The choropleth's bands of single-bidder share, light to dark. Departments range from about 15 % to 85 % and towns'
// quintiles fall near 42, 53, 64 and 74 % (2024 to 2026), so these bands keep every colour in use.
export const SHARE_BINS = [0.3, 0.45, 0.6, 0.75] as const;

export type RankingTab = "towns" | "entities";

export type CitizenQuery = { department: string; sector: string; method: Method | ""; tab: RankingTab };

const TAB_PARAM = "tab";
const ENTITIES_VALUE = "entidades";

export type Figures = {
  contracts: number;
  singleBidder: number;
  // Both null with insufficient data.
  share: number | null;
  median: number | null;
  enough: boolean;
};

export type Tallies = { country: Histogram; departments: Map<string, Histogram>; towns: Map<number, Histogram> };

// Bidders are counted 1, 2, 3, 4 and 5 or more.
export const BUCKETS = 5;

export const emptyHistogram = (): Histogram => [0, 0, 0, 0, 0];

export const EMPTY_FIGURES: Figures = { contracts: 0, singleBidder: 0, share: null, median: null, enough: false };

export function addInto(total: Histogram, add: Histogram) {
  for (let i = 0; i < total.length; i++) total[i] += add[i];
}

// The median of the bidders, counting five or more as five, as statistics.median does: the middle value, or the mean of
// the two middle values of an even count.
function medianOf(histogram: Histogram, contracts: number): number {
  const valueAt = (position: number) => {
    let seen = 0;
    for (let bucket = 0; bucket < histogram.length; bucket++) {
      seen += histogram[bucket];
      if (position < seen) return bucket + 1;
    }
    return histogram.length;
  };
  const middle = Math.floor(contracts / 2);
  return contracts % 2 ? valueAt(middle) : (valueAt(middle - 1) + valueAt(middle)) / 2;
}

export function figuresOf(histogram: Histogram): Figures {
  const contracts = histogram.reduce((a, b) => a + b, 0);
  const singleBidder = histogram[0];
  const enough = contracts >= MIN_CONTRACTS;
  return {
    contracts,
    singleBidder,
    share: enough ? singleBidder / contracts : null,
    median: enough ? medianOf(histogram, contracts) : null,
    enough,
  };
}

// Towns and departments hold local entities only; national entities count only for the country.
export function tallies(data: CitizenData, method: Method | ""): Tallies {
  const country = emptyHistogram();
  const departments = new Map<string, Histogram>();
  const towns = new Map<number, Histogram>();
  for (const c of data.counts) {
    if (method && c.method !== method) continue;
    addInto(country, c.bidders);
    if (c.town === null) continue;
    const department = data.towns[c.town].department;
    if (!departments.has(department)) departments.set(department, emptyHistogram());
    addInto(departments.get(department)!, c.bidders);
    if (!towns.has(c.town)) towns.set(c.town, emptyHistogram());
    addInto(towns.get(c.town)!, c.bidders);
  }
  return { country, departments, towns };
}

export const shareBin = (share: number) => SHARE_BINS.filter((bin) => share >= bin).length;

// The sequential amber ramp of the approved mockup, one step per share band.
export const SHARE_COLORS = ["#FBEFD5", "#F2CD85", "#E0A12C", "#B87503", "#7A4E00"] as const;

export const shareColor = (share: number) => SHARE_COLORS[shareBin(share)];

// Whole percentage points above (positive) or below the country.
export const compareWithCountry = (share: number, country: number) => Math.round(share * 100) - Math.round(country * 100);

// URL parameters are short, like the results page's.
export function parseCitizenQuery(params: URLSearchParams): CitizenQuery {
  const department = params.get("d") ?? "";
  const sector = params.get("s") ?? "";
  const method = params.get("m") ?? "";
  return {
    department: (DEPARTMENTS as readonly string[]).includes(department) ? department : "",
    sector: /^\d{2}$/.test(sector) ? sector : "",
    method: (METHODS as readonly string[]).includes(method) ? (method as Method) : "",
    tab: params.get(TAB_PARAM) === ENTITIES_VALUE ? "entities" : "towns",
  };
}

export function citizenSearch({ department, sector, method, tab }: CitizenQuery): string {
  const params = new URLSearchParams();
  if (department) params.set("d", department);
  if (sector) params.set("s", sector);
  if (method) params.set("m", method);
  if (tab === "entities") params.set(TAB_PARAM, ENTITIES_VALUE);
  const search = params.toString();
  return search ? `?${search}` : "";
}
