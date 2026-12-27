import { readFile } from "node:fs/promises";
import path from "node:path";
import { createDatabaseConnector } from "@aws-amplifygen3/db-js";
import pg from "pg";

// A deployment builds before it applies its migrations, so a new table or column may not exist yet.
const NOT_MIGRATED_YET = new Set(["42P01", "42703"]);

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

async function query<T>(sql: string, values: unknown[] = []): Promise<T[]> {
  const client = new pg.Client(await createDatabaseConnector().pgConfig());
  await client.connect();
  try {
    return (await client.query(sql, values)).rows as T[];
  } finally {
    await client.end();
  }
}

// Runs as the tables' owner, past row level security, so the caller must have proved whose rows it may touch.
export async function write(sql: string, values: unknown[]): Promise<void> {
  if (source() !== "database") throw new Error("no database to write to");
  await query(sql, values);
}

export async function readRows<T>(fixture: string, sql: string): Promise<T[] | null> {
  switch (source()) {
    case "fixtures": {
      const file = path.join(process.cwd(), process.env.DATA_FIXTURES!, `${fixture}.json`);
      return JSON.parse(await readFile(file, "utf8")) as T[];
    }
    case "database": {
      try {
        return await query<T>(sql);
      } catch (error) {
        if (NOT_MIGRATED_YET.has((error as { code?: string }).code ?? "")) return null;
        throw error;
      }
    }
    case "none":
      return null;
  }
}
