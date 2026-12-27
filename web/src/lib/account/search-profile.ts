import { DEFAULT_QUERY, type Query } from "@/lib/results";

// The one saved search of an account: a category, always, and the search's own filters.
export type SearchProfile = Pick<Query, "category" | "region" | "amount" | "lowOnly">;

export function profileToQuery(profile: SearchProfile): Query {
  return { ...DEFAULT_QUERY, ...profile };
}

// Typed words without a chosen category are no profile: alerts match categories, not words.
export function queryToProfile({ category, region, amount, lowOnly }: Query): SearchProfile | null {
  return category ? { category, region, amount, lowOnly } : null;
}
