import { unstable_cache } from "next/cache";
import { isSector } from "../planned-purchases-file";
import {
  type CategoryIndicator,
  encodeSectorIndicators,
  type PriceIndicator,
  type SectorIndicatorsFile,
  type WinnersIndicator,
} from "../sector-indicators-file";
import { WEEKLY_TAG } from "./entity-indicators";
import { readLoadedAt } from "./load-log";
import { readRows } from "./source";

async function readSectorIndicatorsFile(sector: string): Promise<SectorIndicatorsFile | null> {
  // Two digits, checked here, so the sector can sit in the query text.
  if (!isSector(sector)) return null;
  const [categories, prices, winners, loadedAt] = await Promise.all([
    readRows<CategoryIndicator>(
      "category-indicators",
      `select category, contracts, single_bidder as "singleBidder", median_bidders::float8 as "medianBidders", level
         from public.category_indicators
        where category like '${sector}%'
        order by category`,
    ),
    readRows<PriceIndicator>(
      "reference-prices",
      `select code, method, contracts, p25::float8 as p25, median::float8 as median, p75::float8 as p75
         from public.reference_prices
        where code like '${sector}%'
        order by code, method`,
    ),
    readRows<WinnersIndicator>(
      "frequent-winners",
      `select entity, family, contracts, json_agg(json_build_array(company, won) order by rank) as winners
         from public.frequent_winners
        where family like '${sector}%'
        group by entity, family, contracts
        order by entity, family`,
    ),
    readLoadedAt("weekly"),
  ]);
  if (!categories) return null;
  // The fixture files hold every sector; the database queries already returned only this one. No prices or winners yet
  // read as none, so the competition figures still show while a deployment's migration is pending.
  return encodeSectorIndicators(
    loadedAt,
    categories.filter((c) => c.category.startsWith(sector)),
    (prices ?? []).filter((p) => p.code.startsWith(sector)),
    (winners ?? []).filter((w) => w.family.startsWith(sector)),
  );
}

export const getSectorIndicatorsFile = unstable_cache(readSectorIndicatorsFile, ["sector-indicators"], {
  tags: [WEEKLY_TAG],
});
