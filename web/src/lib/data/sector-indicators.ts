import { unstable_cache } from "next/cache";
import { isSector } from "../planned-purchases-file";
import { type CategoryIndicator, encodeSectorIndicators, type SectorIndicatorsFile } from "../sector-indicators-file";
import { WEEKLY_TAG } from "./entity-indicators";
import { readLoadedAt } from "./load-log";
import { readRows } from "./source";

async function readSectorIndicatorsFile(sector: string): Promise<SectorIndicatorsFile | null> {
  // Two digits, checked here, so the sector can sit in the query text.
  if (!isSector(sector)) return null;
  const [categories, loadedAt] = await Promise.all([
    readRows<CategoryIndicator>(
      "category-indicators",
      `select category, contracts, single_bidder as "singleBidder", median_bidders::float8 as "medianBidders", level
         from public.category_indicators
        where category like '${sector}%'
        order by category`,
    ),
    readLoadedAt("weekly"),
  ]);
  if (!categories) return null;
  // The fixture file holds every sector; the database query already returned only this one.
  return encodeSectorIndicators(
    loadedAt,
    categories.filter((c) => c.category.startsWith(sector)),
  );
}

export const getSectorIndicatorsFile = unstable_cache(readSectorIndicatorsFile, ["sector-indicators"], {
  tags: [WEEKLY_TAG],
});
