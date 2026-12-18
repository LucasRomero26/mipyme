import { unstable_cache } from "next/cache";
import {
  encodeEntityIndicators,
  type EntityIndicator,
  type EntityIndicatorsFile,
  type TownIndicator,
} from "../entity-indicators-file";
import { readLoadedAt } from "./load-log";
import { readRows } from "./source";

// Revalidated by the weekly run, which recomputes the historical indicators; keep in step with the ETL.
export const WEEKLY_TAG = "weekly";

const FIGURES = `contracts, single_bidder as "singleBidder", median_bidders::float8 as "medianBidders", level`;

async function readEntityIndicatorsFile(): Promise<EntityIndicatorsFile | null> {
  const [entities, towns, loadedAt] = await Promise.all([
    readRows<EntityIndicator>("entity-indicators", `select code, ${FIGURES} from public.entity_indicators order by code`),
    readRows<TownIndicator>(
      "town-indicators",
      `select department, city, latitude::float8 as latitude, longitude::float8 as longitude, ${FIGURES}
         from public.town_indicators
        order by department, city`,
    ),
    readLoadedAt("weekly"),
  ]);
  if (!entities || !towns) return null;
  return encodeEntityIndicators(loadedAt, entities, towns);
}

export const getEntityIndicatorsFile = unstable_cache(readEntityIndicatorsFile, ["entity-indicators"], {
  tags: [WEEKLY_TAG],
});
