import { unstable_cache } from "next/cache";
import {
  type CitizenCountRecord,
  type CitizenEntity,
  type CitizenFile,
  type CitizenSector,
  encodeCitizen,
  isCitizenSlice,
} from "../citizen-file";
import { WEEKLY_TAG } from "./entity-indicators";
import { readLoadedAt } from "./load-log";
import { readRows } from "./source";

async function readCitizenFile(slice: string): Promise<CitizenFile | null> {
  // 'all' or two digits, checked here, so the slice can sit in the query text.
  if (!isCitizenSlice(slice)) return null;
  const [sectors, entities, counts, loadedAt] = await Promise.all([
    readRows<CitizenSector>(
      "citizen-sectors",
      `select code, name_es as es, name_en as en from public.citizen_sectors order by code`,
    ),
    readRows<CitizenEntity>("citizen-entities", `select code, name, national from public.citizen_entities order by code`),
    readRows<CitizenCountRecord & { sector: string }>(
      "citizen-counts",
      `select c.sector, c.entity, c.department, c.city, t.latitude::float8 as latitude, t.longitude::float8 as longitude,
              c.year, c.method, c.bidders
         from public.citizen_counts c
         left join public.town_indicators t on t.department = c.department and t.city = c.city
        where c.sector = '${slice}'
        order by c.entity, c.department, c.city, c.year, c.method`,
    ),
    readLoadedAt("weekly"),
  ]);
  if (!sectors || !entities || !counts) return null;
  // The fixture file holds every slice; the database query already returned only this one.
  return encodeCitizen(
    loadedAt,
    sectors,
    entities,
    counts.filter((c) => c.sector === slice),
  );
}

export const getCitizenFile = unstable_cache(readCitizenFile, ["citizen"], { tags: [WEEKLY_TAG] });
