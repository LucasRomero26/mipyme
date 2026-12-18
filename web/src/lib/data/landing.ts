import { unstable_cache } from "next/cache";
import { readRows } from "./source";

// Revalidated by the ETL after each daily load; keep in step with DAILY_TAG in the ETL.
export const DAILY_TAG = "daily";

export type FeaturedProcess = {
  id: string;
  name: string;
  entity: string;
  basePrice: number;
  deadline: string;
};

export type LandingFigures = {
  openCount: number;
  openValue: number;
  updatedAt: string;
  featured: FeaturedProcess | null;
};

async function readLandingFigures(): Promise<LandingFigures | null> {
  const rows = await readRows<LandingFigures>(
    "landing",
    `select f.open_count as "openCount",
            f.open_value::float8 as "openValue",
            to_char(l.loaded_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "updatedAt",
            f.featured
       from public.landing_figures f
      cross join public.load_log l
      where l.kind = 'daily'`,
  );
  return rows?.[0] ?? null;
}

// No time-based expiry: only a revalidation of DAILY_TAG refreshes it, so visitors never reach the database.
export const getLandingFigures = unstable_cache(readLandingFigures, ["landing-figures"], { tags: [DAILY_TAG] });
