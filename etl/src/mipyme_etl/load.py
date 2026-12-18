import json
from datetime import UTC, datetime

import psycopg

from mipyme_etl.daily import DailyTables
from mipyme_etl.open_processes import OpenProcess


def _featured_json(process: OpenProcess | None) -> str | None:
    if not process:
        return None
    return json.dumps(
        {
            "id": process.id,
            "name": process.name,
            "entity": process.entity,
            "basePrice": process.base_price,
            "deadline": process.deadline.astimezone(UTC).isoformat(timespec="seconds"),
        },
        ensure_ascii=False,
    )


def replace_daily(conninfo: str, tables: DailyTables, loaded_at: datetime) -> None:
    # One transaction replaces the daily tables and the load log together, so a failed run rolls back to the previous
    # load. TRUNCATE locks the tables until the commit: a reader waits and then sees the whole new load, never part of
    # it. Only the ISR rebuilds the ETL itself triggers after the commit read these tables. TRUNCATE also leaves no
    # dead rows to bloat storage.
    landing = tables.landing
    with psycopg.connect(conninfo) as conn, conn.transaction():
        conn.execute("truncate public.landing_figures")
        conn.execute(
            "insert into public.landing_figures (open_count, open_value, featured) values (%s, %s, %s)",
            (landing.open_count, landing.open_value, _featured_json(landing.featured)),
        )
        conn.execute(
            """insert into public.load_log (kind, loaded_at, newest_publication) values ('daily', %s, %s)
               on conflict (kind) do update
               set loaded_at = excluded.loaded_at, newest_publication = excluded.newest_publication""",
            (loaded_at, tables.newest_publication),
        )
