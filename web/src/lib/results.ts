import type { Competition } from "./entity-indicators-file";
import type { OpenProcess } from "./open-processes-file";
import type { PlannedPurchase } from "./planned-purchases-file";
import { DEPARTMENTS } from "./departments";
import { TIME_ZONE } from "./format";
import { normalize, searchWords } from "./text";

export const AMOUNTS = { s: [0, 100e6], m: [100e6, 500e6], l: [500e6, Infinity] } as const;
export type Amount = "" | keyof typeof AMOUNTS;
// For planned purchases "due" orders by the month they are expected to open.
export type Sort = "due" | "value" | "competition";
export type Tab = "open" | "planned";
// category is a 6-digit UNSPSC class; once one is chosen, the typed words no longer filter.
export type Query = {
  q: string;
  category: string;
  region: string;
  amount: Amount;
  lowOnly: boolean;
  sort: Sort;
  tab: Tab;
};

export const DEFAULT_QUERY: Query = {
  q: "",
  category: "",
  region: "",
  amount: "",
  lowOnly: false,
  sort: "due",
  tab: "open",
};

// URL parameter names and values are Spanish because the landing's search form and shared links use them.
const SORT_PARAM: Record<Sort, string> = { due: "", value: "valor", competition: "competencia" };
const LOW_ONLY_PARAM = "competencia";
const LOW_ONLY_VALUE = "poca";
const TAB_PARAM = "tab";
const PLANNED_VALUE = "planeadas";

// A result with its entity's competition figures, when the entity has any awarded process on record.
export type ListedProcess = OpenProcess & { kind: "open"; competition: Competition | null };
export type ListedPlannedPurchase = PlannedPurchase & { kind: "planned"; competition: Competition | null };
export type ListedItem = ListedProcess | ListedPlannedPurchase;

export function processesWithCompetition(processes: OpenProcess[], entities: Map<string, Competition>): ListedProcess[] {
  return processes.map((p) => ({ ...p, kind: "open", competition: entities.get(p.entity.code) ?? null }));
}

export function plannedWithCompetition(plans: PlannedPurchase[], entities: Map<string, Competition>): ListedPlannedPurchase[] {
  return plans.map((p) => ({ ...p, kind: "planned", competition: entities.get(p.entity.code) ?? null }));
}

export function parseQuery(params: URLSearchParams): Query {
  const region = params.get("r") ?? "";
  const amount = params.get("a") ?? "";
  const category = params.get("c") ?? "";
  const chosen = /^\d{6}$/.test(category);
  return {
    q: chosen ? "" : (params.get("q") ?? "").trim(),
    category: chosen ? category : "",
    region: (DEPARTMENTS as readonly string[]).includes(region) ? region : "",
    amount: amount in AMOUNTS ? (amount as Amount) : "",
    lowOnly: params.get(LOW_ONLY_PARAM) === LOW_ONLY_VALUE,
    sort: (Object.keys(SORT_PARAM) as Sort[]).find((s) => SORT_PARAM[s] && SORT_PARAM[s] === params.get("orden")) ?? "due",
    tab: params.get(TAB_PARAM) === PLANNED_VALUE ? "planned" : "open",
  };
}

export function queryToSearch(query: Query): string {
  const params = new URLSearchParams();
  if (query.category) params.set("c", query.category);
  else if (query.q) params.set("q", query.q);
  if (query.region) params.set("r", query.region);
  if (query.amount) params.set("a", query.amount);
  if (query.lowOnly) params.set(LOW_ONLY_PARAM, LOW_ONLY_VALUE);
  if (SORT_PARAM[query.sort]) params.set("orden", SORT_PARAM[query.sort]);
  if (query.tab === "planned") params.set(TAB_PARAM, PLANNED_VALUE);
  const search = params.toString();
  return search ? `?${search}` : "";
}

export function matchResults<T extends ListedItem>(items: T[], query: Query, now: Date): T[] {
  const words = query.category ? [] : searchWords(query.q);
  const range = query.amount ? AMOUNTS[query.amount] : null;
  const month = bogotaMonth(now);
  const found = items.filter((p) => {
    if (p.kind === "open" && Date.parse(p.deadline) <= now.getTime()) return false;
    // The daily load drops past months too, but a late load at the turn of a month would still show them.
    if (p.kind === "planned" && p.month < month) return false;
    if (query.region && !p.entity.national && p.entity.department !== query.region) return false;
    if (range && (p.price === null || p.price < range[0] || p.price >= range[1])) return false;
    if (query.category && !inCategory(p, query.category)) return false;
    if (query.lowOnly && p.competition?.level !== "low") return false;
    if (!words.length) return true;
    const name = normalize(p.name ?? "");
    return words.every((word) => name.includes(word));
  });
  const byDue = (a: T, b: T) => due(a).localeCompare(due(b)) || a.id.localeCompare(b.id);
  const byValue = (a: T, b: T) => (b.price ?? -1) - (a.price ?? -1) || byDue(a, b);
  const byCompetition = (a: T, b: T) => singleBidderShare(b) - singleBidderShare(a) || byDue(a, b);
  return found.sort({ due: byDue, value: byValue, competition: byCompetition }[query.sort]);
}

// This month in Bogotá as YYYY-MM, the form planned purchases give their month in.
function bogotaMonth(now: Date): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: TIME_ZONE, year: "numeric", month: "2-digit" }).format(now);
}

function inCategory(item: ListedItem, category: string): boolean {
  return item.kind === "open" ? item.category?.slice(0, 6) === category : item.categories.some((c) => c.startsWith(category));
}

// When the offer deadline closes, or the month a planned purchase is expected to open; both sort as text.
function due(item: ListedItem): string {
  return item.kind === "open" ? item.deadline : item.month;
}

// Least competition first; entities with too few contracts to tell, or none on record, go last.
function singleBidderShare({ competition: c }: ListedItem): number {
  return c && c.level !== "insufficient" ? c.singleBidder / c.contracts : -1;
}
