import type { OpenProcess } from "./open-processes-file";
import { DEPARTMENTS } from "./departments";
import { normalize, searchWords } from "./text";

export const AMOUNTS = { s: [0, 100e6], m: [100e6, 500e6], l: [500e6, Infinity] } as const;
export type Amount = "" | keyof typeof AMOUNTS;
export type Sort = "due" | "value";
// category is a 6-digit UNSPSC class; once one is chosen, the typed words no longer filter.
export type Query = { q: string; category: string; region: string; amount: Amount; sort: Sort };

export const DEFAULT_QUERY: Query = { q: "", category: "", region: "", amount: "", sort: "due" };

// URL parameter names and values are Spanish because the landing's search form and shared links use them.
const SORT_PARAM: Record<Sort, string> = { due: "", value: "valor" };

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
    sort: params.get("orden") === SORT_PARAM.value ? "value" : "due",
  };
}

export function queryToSearch(query: Query): string {
  const params = new URLSearchParams();
  if (query.category) params.set("c", query.category);
  else if (query.q) params.set("q", query.q);
  if (query.region) params.set("r", query.region);
  if (query.amount) params.set("a", query.amount);
  if (SORT_PARAM[query.sort]) params.set("orden", SORT_PARAM[query.sort]);
  const search = params.toString();
  return search ? `?${search}` : "";
}

export function matchProcesses(processes: OpenProcess[], query: Query, now: Date): OpenProcess[] {
  const words = query.category ? [] : searchWords(query.q);
  const range = query.amount ? AMOUNTS[query.amount] : null;
  const found = processes.filter((p) => {
    if (Date.parse(p.deadline) <= now.getTime()) return false;
    if (query.region && !p.entity.national && p.entity.department !== query.region) return false;
    if (range && (p.price === null || p.price < range[0] || p.price >= range[1])) return false;
    if (query.category && p.category?.slice(0, 6) !== query.category) return false;
    if (!words.length) return true;
    const name = normalize(p.name ?? "");
    return words.every((word) => name.includes(word));
  });
  const byDeadline = (a: OpenProcess, b: OpenProcess) => a.deadline.localeCompare(b.deadline) || a.id.localeCompare(b.id);
  const byValue = (a: OpenProcess, b: OpenProcess) => (b.price ?? -1) - (a.price ?? -1) || byDeadline(a, b);
  return found.sort(query.sort === "value" ? byValue : byDeadline);
}
