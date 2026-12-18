import { readRows } from "./source";

// When the last daily or weekly load finished, as an ISO time in UTC; null before the first one.
export async function readLoadedAt(kind: "daily" | "weekly"): Promise<string | null> {
  const rows = await readRows<{ loadedAt: string }>(
    `${kind}-load-log`,
    `select to_char(loaded_at at time zone 'UTC', 'YYYY-MM-DD"T"HH24:MI:SS"Z"') as "loadedAt"
       from public.load_log
      where kind = '${kind}'`,
  );
  return rows?.[0]?.loadedAt ?? null;
}
