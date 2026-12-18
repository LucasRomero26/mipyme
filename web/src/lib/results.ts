import type { Competition } from "./entity-indicators-file";
import type { OpenProcess } from "./open-processes-file";
import { DEPARTMENTS } from "./departments";
import { normalize, searchWords } from "./text";

export const AMOUNTS = { s: [0, 100e6], m: [100e6, 500e6], l: [500e6, Infinity] } as const;
export type Amount = "" | keyof typeof AMOUNTS;
export type Sort = "due" | "value" | "competition";
// category is a 6-digit UNSPSC class; once one is chosen, the typed words no longer filter.
export type Query = { q: string; category: string; region: string; amount: Amount; lowOnly: boolean; sort: Sort };

export const DEFAULT_QUERY: Query = { q: "", category: "", region: "", amount: "", lowOnly: false, sort: "due" };

// URL parameter names and values are Spanish because the landing's search form and shared links use them.
const SORT_PARAM: Record<Sort, string> = { due: "", value: "valor", competition: "competencia" };
const LOW_ONLY_PARAM = "competencia";
const LOW_ONLY_VALUE = "poca";

// An open process with its entity's competition figures, when the entity has any awarded process on record.
export type ListedProcess = OpenProcess & { competition: Competition | null };

export function withCompetition(processes: OpenProcess[], entities: Map<string, Competition>): ListedProcess[] {
  return processes.map((p) => ({ ...p, competition: entities.get(p.entity.code) ?? null }));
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
  const search = params.toString();
  return search ? `?${search}` : "";
}

export function matchProcesses(processes: ListedProcess[], query: Query, now: Date): ListedProcess[] {
  const words = query.category ? [] : searchWords(query.q);
  const range = query.amount ? AMOUNTS[query.amount] : null;
  const found = processes.filter((p) => {
    if (Date.parse(p.deadline) <= now.getTime()) return false;
    if (query.region && !p.entity.national && p.entity.department !== query.region) return false;
    if (range && (p.price === null || p.price < range[0] || p.price >= range[1])) return false;
    if (query.category && p.category?.slice(0, 6) !== query.category) return false;
    if (query.lowOnly && p.competition?.level !== "low") return false;
    if (!words.length) return true;
    const name = normalize(p.name ?? "");
    return words.every((word) => name.includes(word));
  });
  const byDeadline = (a: ListedProcess, b: ListedProcess) => a.deadline.localeCompare(b.deadline) || a.id.localeCompare(b.id);
  const byValue = (a: ListedProcess, b: ListedProcess) => (b.price ?? -1) - (a.price ?? -1) || byDeadline(a, b);
  const byCompetition = (a: ListedProcess, b: ListedProcess) => singleBidderShare(b) - singleBidderShare(a) || byDeadline(a, b);
  return found.sort({ due: byDeadline, value: byValue, competition: byCompetition }[query.sort]);
}

// Least competition first; entities with too few contracts to tell, or none on record, go last.
function singleBidderShare({ competition: c }: ListedProcess): number {
  return c && c.level !== "insufficient" ? c.singleBidder / c.contracts : -1;
}
