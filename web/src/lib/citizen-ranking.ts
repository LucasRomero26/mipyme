import type { Lang } from "@/i18n/lang";
import { addInto, BUCKETS, emptyHistogram, type Figures, figuresOf, type RankingTab } from "./citizen";
import type { CitizenData, Histogram } from "./citizen-file";
import type { Method } from "./open-processes-file";
import { normalize } from "./text";

export type RankingSort = "share" | "contracts" | "name";

export const RANKING_SORTS: RankingSort[] = ["share", "contracts", "name"];
export const CITIZEN_YEARS = [2024, 2025, 2026] as const;

// Glossary: a single-bidder share of 50 % or more over at least 10 contracts.
const PATTERN_SHARE = 0.5;
const PATTERN_CONTRACTS = 10;

export type RankingRow = {
  // Stable across filters: "t" plus the town index, or "e" plus the entity code.
  key: string;
  kind: "town" | "entity";
  name: string;
  department: string | null;
  // The entity's town; for a town row, null.
  town: string | null;
  national: boolean;
  // The town a town row stands for, so a tapped bubble finds its row; null for entities.
  townIndex: number | null;
  figures: Figures;
  years: Map<number, Figures>;
  methods: Map<Method, Figures>;
};

type Tally = { histogram: Histogram; years: Map<number, Histogram>; methods: Map<Method, Histogram> };

function tallyInto(tallies: Map<string, Tally>, key: string, year: number, method: Method, bidders: Histogram) {
  let tally = tallies.get(key);
  if (!tally) tallies.set(key, (tally = { histogram: emptyHistogram(), years: new Map(), methods: new Map() }));
  addInto(tally.histogram, bidders);
  if (!tally.years.has(year)) tally.years.set(year, emptyHistogram());
  addInto(tally.years.get(year)!, bidders);
  if (!tally.methods.has(method)) tally.methods.set(method, emptyHistogram());
  addInto(tally.methods.get(method)!, bidders);
}

const figuresMap = <K>(histograms: Map<K, Histogram>) =>
  new Map([...histograms].map(([key, histogram]) => [key, figuresOf(histogram)]));

// The rows of one tab under the filters. Within a department, towns and entities are its local ones: national
// entities buy for the whole country and appear only there.
export function rankingRows(data: CitizenData, tab: RankingTab, department: string, method: Method | ""): RankingRow[] {
  const tallies = new Map<string, Tally>();
  const entityTown = new Map<number, number | null>();
  for (const c of data.counts) {
    if (method && c.method !== method) continue;
    const town = c.town === null ? null : data.towns[c.town];
    if (department && town?.department !== department) continue;
    if (tab === "towns") {
      if (c.town === null || !town?.city) continue;
      tallyInto(tallies, `t${c.town}`, c.year, c.method, c.bidders);
    } else {
      if (department && data.entities[c.entity].national) continue;
      if (c.town !== null && !entityTown.has(c.entity)) entityTown.set(c.entity, c.town);
      tallyInto(tallies, `e${c.entity}`, c.year, c.method, c.bidders);
    }
  }
  return [...tallies].map(([key, tally]): RankingRow => {
    const index = Number(key.slice(1));
    const shared = {
      figures: figuresOf(tally.histogram),
      years: figuresMap(tally.years),
      methods: figuresMap(tally.methods),
    };
    if (tab === "towns") {
      const town = data.towns[index];
      return {
        key,
        kind: "town",
        name: town.city!,
        department: town.department,
        town: null,
        national: false,
        townIndex: index,
        ...shared,
      };
    }
    const entity = data.entities[index];
    const townIndex = entity.national ? null : entityTown.get(index);
    const town = townIndex == null ? null : data.towns[townIndex];
    return {
      key: `e${entity.code}`,
      kind: "entity",
      // SECOP sometimes leaves the name out; the entity code still identifies it.
      name: entity.name ?? entity.code,
      department: town?.department ?? null,
      town: town?.city ?? null,
      national: entity.national,
      townIndex: null,
      ...shared,
    };
  });
}

export function searchRows(rows: RankingRow[], text: string): RankingRow[] {
  const wanted = normalize(text.trim());
  if (!wanted) return rows;
  return rows.filter((row) =>
    normalize([row.name, row.town, row.department].filter(Boolean).join(" ")).includes(wanted),
  );
}

// By share, rows with insufficient data go last; ties fall to more contracts, then the name.
export function sortRows(rows: RankingRow[], sort: RankingSort, lang: Lang): RankingRow[] {
  const byName = (a: RankingRow, b: RankingRow) => a.name.localeCompare(b.name, lang);
  const byContracts = (a: RankingRow, b: RankingRow) => b.figures.contracts - a.figures.contracts;
  const compare: Record<RankingSort, (a: RankingRow, b: RankingRow) => number> = {
    name: byName,
    contracts: (a, b) => byContracts(a, b) || byName(a, b),
    share: (a, b) =>
      Number(b.figures.share !== null) - Number(a.figures.share !== null) ||
      (b.figures.share ?? 0) - (a.figures.share ?? 0) ||
      byContracts(a, b) ||
      byName(a, b),
  };
  return [...rows].sort(compare[sort]);
}

export const isPatternToReview = ({ share, contracts }: Figures) =>
  share !== null && share >= PATTERN_SHARE && contracts >= PATTERN_CONTRACTS;

// The CSV's translated words: its header line and the values of its type and enough-data columns.
export type CsvText = { head: string; town: string; entity: string; nationalEntity: string; yes: string; no: string };

// A spreadsheet runs a cell starting with one of these as a formula, even quoted; SECOP names are not ours to trust.
const FORMULA_START = /^[=+\-@\t\r]/;

// Aggregates only. The share is a proportion from 0 to 1; a median in the last bucket keeps its "+", as on screen.
// A byte order mark lets spreadsheet programs read the accents.
export function rankingCsv(rows: RankingRow[], text: CsvText): string {
  const cell = (value: string | number) => {
    const plain = String(value);
    return `"${(FORMULA_START.test(plain) ? `'${plain}` : plain).replaceAll('"', '""')}"`;
  };
  const median = ({ median }: Figures) => (median === null ? "" : median > BUCKETS - 1 ? `${median}+` : median);
  const lines = rows.map((row) =>
    [
      row.name,
      row.kind === "town" ? text.town : row.national ? text.nationalEntity : text.entity,
      row.kind === "town" ? row.name : (row.town ?? ""),
      row.department ?? "",
      row.figures.share === null ? "" : row.figures.share.toFixed(3),
      median(row.figures),
      row.figures.contracts,
      row.figures.enough ? text.yes : text.no,
    ]
      .map(cell)
      .join(","),
  );
  return "\uFEFF" + [text.head, ...lines].join("\r\n");
}
