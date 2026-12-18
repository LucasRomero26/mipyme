import { unstable_cache } from "next/cache";
import {
  type Duration,
  encodeOpenProcesses,
  type Entity,
  type OpenProcessesFile,
  type ProcessRecord,
} from "../open-processes-file";
import { DAILY_TAG } from "./landing";
import { readLoadedAt } from "./load-log";
import { readRows } from "./source";

type DetailRecord = { id: string; published: string | null; duration: Duration | null };

async function readOpenProcessesFile(): Promise<OpenProcessesFile | null> {
  const [entities, processes, details, loadedAt] = await Promise.all([
    // The entities table also lists those with only planned purchases.
    readRows<Entity>(
      "entities",
      `select code, name, department, national from public.entities
        where code in (select entity_code from public.open_processes)
        order by code`,
    ),
    readRows<ProcessRecord>(
      "open-processes",
      `select id, reference, name, entity_code as "entityCode", city, method, category,
              base_price::float8 as price,
              to_char(deadline at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as deadline, url
         from public.open_processes
        order by deadline, id`,
    ),
    // Only the detail page needs these, so the search keeps working when a build runs before the migration that
    // adds their columns.
    readRows<DetailRecord>(
      "open-process-details",
      `select id, to_char(published_at at time zone 'America/Bogota', 'YYYY-MM-DD') as published,
              case when duration_amount is null then null else json_build_array(duration_amount, duration_unit) end
                as duration
         from public.open_processes`,
    ),
    readLoadedAt("daily"),
  ]);
  if (!entities || !processes) return null;
  const byId = new Map(details?.map((d) => [d.id, d]));
  return encodeOpenProcesses(
    loadedAt,
    entities,
    processes.map((p) => ({ ...p, published: byId.get(p.id)?.published, duration: byId.get(p.id)?.duration })),
  );
}

export const getOpenProcessesFile = unstable_cache(readOpenProcessesFile, ["open-processes"], { tags: [DAILY_TAG] });
