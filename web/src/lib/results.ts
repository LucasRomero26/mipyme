import type { OpenProcess } from "./open-processes-file";
import { DEPARTMENTS } from "./departments";

export const AMOUNTS = { s: [0, 100e6], m: [100e6, 500e6], l: [500e6, Infinity] } as const;
export type Amount = "" | keyof typeof AMOUNTS;
export type Sort = "due" | "value";
export type Query = { q: string; region: string; amount: Amount; sort: Sort };

export const DEFAULT_QUERY: Query = { q: "", region: "", amount: "", sort: "due" };

// URL parameter names and values are Spanish because the landing's search form and shared links use them.
const SORT_PARAM: Record<Sort, string> = { due: "", value: "valor" };

export function parseQuery(params: URLSearchParams): Query {
  const region = params.get("r") ?? "";
  const amount = params.get("a") ?? "";
  return {
    q: (params.get("q") ?? "").trim(),
    region: (DEPARTMENTS as readonly string[]).includes(region) ? region : "",
    amount: amount in AMOUNTS ? (amount as Amount) : "",
    sort: params.get("orden") === SORT_PARAM.value ? "value" : "due",
  };
}

export function queryToSearch(query: Query): string {
  const params = new URLSearchParams();
  if (query.q) params.set("q", query.q);
  if (query.region) params.set("r", query.region);
  if (query.amount) params.set("a", query.amount);
  if (SORT_PARAM[query.sort]) params.set("orden", SORT_PARAM[query.sort]);
  const search = params.toString();
  return search ? `?${search}` : "";
}

export function normalize(text: string): string {
  return text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

function tokens(q: string): string[] {
  return normalize(q).split(/[^\p{L}\p{N}]+/u).filter((word) => word.length >= 2);
}

export function matchProcesses(processes: OpenProcess[], query: Query, now: Date): OpenProcess[] {
  const words = tokens(query.q);
  const range = query.amount ? AMOUNTS[query.amount] : null;
  const found = processes.filter((p) => {
    if (Date.parse(p.deadline) <= now.getTime()) return false;
    if (query.region && !p.entity.national && p.entity.department !== query.region) return false;
    if (range && (p.price === null || p.price < range[0] || p.price >= range[1])) return false;
    if (!words.length) return true;
    const name = normalize(p.name ?? "");
    return words.every((word) => name.includes(word));
  });
  const byDeadline = (a: OpenProcess, b: OpenProcess) => a.deadline.localeCompare(b.deadline) || a.id.localeCompare(b.id);
  const byValue = (a: OpenProcess, b: OpenProcess) => (b.price ?? -1) - (a.price ?? -1) || byDeadline(a, b);
  return found.sort(query.sort === "value" ? byValue : byDeadline);
}
