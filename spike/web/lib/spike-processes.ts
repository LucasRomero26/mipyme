// PROTOTYPE (spike branch, never merged).
import pg from "pg";
import { createDatabaseConnector } from "@aws-amplifygen3/db-js";
import { unstable_cache } from "next/cache";

export const PROCESSES_TAG = "processes";

export type SpikeProcess = {
  id: string;
  entity: string;
  department: string | null;
  city: string | null;
  method: string;
  basePrice: number | null;
  deadline: string | null;
};

async function queryProcesses(): Promise<SpikeProcess[]> {
  const db = createDatabaseConnector();
  const client = new pg.Client(await db.pgConfig());
  await client.connect();
  try {
    const { rows } = await client.query(
      `select id, entity, department, city, method,
              base_price::float8 as "basePrice",
              to_char(deadline at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as deadline
         from public.spike_processes
        order by deadline`,
    );
    console.log(`[spike] database read: ${rows.length} processes`);
    return rows;
  } finally {
    await client.end();
  }
}

// Cached with no time-based expiry: only a revalidation of PROCESSES_TAG refreshes it.
export const getProcesses = unstable_cache(queryProcesses, ["spike-processes"], {
  tags: [PROCESSES_TAG],
});
