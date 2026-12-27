import { DEFAULT_QUERY, type Query, queryToSearch } from "@/lib/results";

// The one saved search of an account: a category, always, and the search's own filters.
export type SearchProfile = Pick<Query, "category" | "region" | "amount" | "lowOnly">;

export function profileToQuery(profile: SearchProfile): Query {
  return { ...DEFAULT_QUERY, ...profile };
}

// Typed words without a chosen category are no profile: alerts match categories, not words.
export function queryToProfile({ category, region, amount, lowOnly }: Query): SearchProfile | null {
  return category ? { category, region, amount, lowOnly } : null;
}

// A search's filters as a query string, without its order or tab, which no profile keeps.
export function filterSearch(query: Query): string {
  return queryToSearch({ ...query, sort: DEFAULT_QUERY.sort, tab: DEFAULT_QUERY.tab });
}

export function profileSearch(profile: SearchProfile): string {
  return filterSearch(profileToQuery(profile));
}

export function isProfileSearch(query: Query, profile: SearchProfile): boolean {
  return filterSearch(query) === profileSearch(profile);
}
