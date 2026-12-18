import { unstable_cache } from "next/cache";
import { encodeOpenProcesses, type Entity, type OpenProcessesFile, type ProcessRecord } from "../open-processes-file";
import { DAILY_TAG } from "./landing";
import { readRows } from "./source";

async function readOpenProcessesFile(): Promise<OpenProcessesFile | null> {
  const [entities, processes, log] = await Promise.all([
    readRows<Entity>("entities", "select code, name, department, national from public.entities order by code"),
    readRows<ProcessRecord>(
      "open-processes",
      `select id, reference, name, entity_code as "entityCode", city, method, category,
              base_price::float8 as price,
              to_char(deadline at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as deadline, url
         from public.open_processes
        order by deadline, id`,
    ),
    readRows<{ updatedAt: string }>(
      "load-log",
      `select to_char(loaded_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "updatedAt"
         from public.load_log
        where kind = 'daily'`,
    ),
  ]);
  if (!entities || !processes) return null;
  return encodeOpenProcesses(log?.[0]?.updatedAt ?? null, entities, processes);
}

export const getOpenProcessesFile = unstable_cache(readOpenProcessesFile, ["open-processes"], { tags: [DAILY_TAG] });
