import { unstable_cache } from "next/cache";
import type { Competition } from "../entity-indicators-file";
import type { Method } from "../open-processes-file";
import type { ReferencePrice } from "../reference-price";
import { WEEKLY_TAG } from "./entity-indicators";
import { readRows } from "./source";

// The landing's example card: facility maintenance and repair, a category most small businesses can picture.
export const EXAMPLE_CATEGORY = "721029";
export const EXAMPLE_METHOD: Method = "minima_cuantia";

export type WeeklyFigures = {
  // Every competitive process awarded nationwide, 2024 to 2026.
  contracts: number;
  singleBidder: number;
  valueYear: number;
  awardedValue: number;
  exampleCompetition: Competition | null;
  examplePrice: ReferencePrice | null;
};

async function readWeeklyFigures(): Promise<WeeklyFigures | null> {
  const rows = await readRows<WeeklyFigures>(
    "weekly-figures",
    `select n.contracts, n.single_bidder as "singleBidder", n.value_year as "valueYear",
            n.awarded_value::float8 as "awardedValue",
            (select json_build_object('contracts', c.contracts, 'singleBidder', c.single_bidder,
                                      'medianBidders', c.median_bidders::float8, 'level', c.level)
               from public.category_indicators c
              where c.category = '${EXAMPLE_CATEGORY}') as "exampleCompetition",
            (select json_build_object('contracts', p.contracts, 'p25', p.p25::float8, 'median', p.median::float8,
                                      'p75', p.p75::float8)
               from public.reference_prices p
              where p.code = '${EXAMPLE_CATEGORY}' and p.method = '${EXAMPLE_METHOD}') as "examplePrice"
       from public.national_figures n`,
  );
  return rows?.[0] ?? null;
}

// Only a revalidation of WEEKLY_TAG refreshes it, like the other historical figures.
export const getWeeklyFigures = unstable_cache(readWeeklyFigures, ["weekly-figures"], { tags: [WEEKLY_TAG] });
