import { DEFAULT_QUERY, type Query, queryToSearch } from "@/lib/results";

// The search's own filters.
type Filters = Pick<Query, "category" | "region" | "amount" | "lowOnly">;

// The one saved search of an account: a category, always, and whether it is emailed what is new in it.
export type SearchProfile = Filters & {
  alerts: boolean;
};

export function profileToQuery({ category, region, amount, lowOnly }: SearchProfile): Query {
  return { ...DEFAULT_QUERY, category, region, amount, lowOnly };
}

// Typed words without a chosen category are no profile: alerts match categories, not words.
export function queryToProfile({ category, region, amount, lowOnly }: Query, alerts: boolean): SearchProfile | null {
  return category ? { category, region, amount, lowOnly, alerts } : null;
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
