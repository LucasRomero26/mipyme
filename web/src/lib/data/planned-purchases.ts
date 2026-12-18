import { unstable_cache } from "next/cache";
import type { Entity } from "../open-processes-file";
import { encodePlannedPurchases, isSector, type PlannedPurchasesFile, type PlannedPurchaseRecord } from "../planned-purchases-file";
import { DAILY_TAG } from "./landing";
import { readLoadedAt } from "./load-log";
import { readRows } from "./source";

async function readPlannedPurchasesFile(sector: string): Promise<PlannedPurchasesFile | null> {
  // Two digits, checked here, so the sector can sit in the query text.
  if (!isSector(sector)) return null;
  const [entities, items, loadedAt] = await Promise.all([
    readRows<Entity>(
      "entities",
      `select code, name, department, national from public.entities
        where code in (select entity_code from public.planned_purchases where sector = '${sector}')
        order by code`,
    ),
    readRows<PlannedPurchaseRecord & { sector: string }>(
      "planned-purchases",
      `select sector, id, name, entity_code as "entityCode", city, method, categories,
              estimated_value::float8 as price, to_char(month, 'YYYY-MM') as month
         from public.planned_purchases
        where sector = '${sector}'
        order by month, id`,
    ),
    readLoadedAt("daily"),
  ]);
  if (!entities || !items) return null;
  // The fixture file holds every sector; the database query already returned only this one.
  return encodePlannedPurchases(loadedAt, entities, items.filter((item) => item.sector === sector));
}

export const getPlannedPurchasesFile = unstable_cache(readPlannedPurchasesFile, ["planned-purchases"], {
  tags: [DAILY_TAG],
});
