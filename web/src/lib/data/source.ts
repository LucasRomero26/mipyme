import { readFile } from "node:fs/promises";
import path from "node:path";
import { createDatabaseConnector } from "@aws-amplifygen3/db-js";
import pg from "pg";

const UNDEFINED_TABLE = "42P01";

// Where server code reads the ETL's tables from: fixture files in tests (DATA_FIXTURES), the backend's
// Postgres relay when the deployment carries its connection (or the local stack under `local run`), or
// nowhere yet, in which case pages show their pending state until a load revalidates them.
function source(): "fixtures" | "database" | "none" {
  if (process.env.DATA_FIXTURES) return "fixtures";
  if (process.env.AMPLIFY_DATABASE_HOST || process.env.AMPLIFY_BACKEND_URL?.startsWith("http://localhost")) {
    return "database";
  }
  return "none";
}

export async function readRows<T>(fixture: string, sql: string): Promise<T[] | null> {
  switch (source()) {
    case "fixtures": {
      const file = path.join(process.cwd(), process.env.DATA_FIXTURES!, `${fixture}.json`);
      return JSON.parse(await readFile(file, "utf8")) as T[];
    }
    case "database": {
      const client = new pg.Client(await createDatabaseConnector().pgConfig());
      await client.connect();
      try {
        return (await client.query(sql)).rows as T[];
      } catch (error) {
        // A deployment builds before it applies its migrations, so a new table may not exist yet.
        if ((error as { code?: string }).code === UNDEFINED_TABLE) return null;
        throw error;
      } finally {
        await client.end();
      }
    }
    case "none":
      return null;
  }
}
