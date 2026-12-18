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
            "entity": process.entity.name,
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
        conn.execute("truncate public.landing_figures, public.entities, public.open_processes, public.categories")
        with conn.cursor().copy("copy public.entities (code, name, nit, national, department) from stdin") as copy:
            for e in tables.entities:
                copy.write_row((e.code, e.name, e.nit, e.national, e.department))
        with conn.cursor().copy(
            """copy public.open_processes
               (id, reference, name, entity_code, city, method, category, base_price, published_at, deadline, url)
               from stdin"""
        ) as copy:
            for p in tables.open_processes:
                copy.write_row(
                    (
                        p.id,
                        p.reference,
                        p.name,
                        p.entity.code,
                        p.city,
                        p.method.value,
                        p.category,
                        p.base_price,
                        p.published_at,
                        p.deadline,
                        p.url,
                    )
                )
        with conn.cursor().copy(
            "copy public.categories (code, name_es, name_en, synonyms, open_count) from stdin"
        ) as copy:
            for c in tables.catalogue.categories:
                copy.write_row((c.code, c.es, c.en, list(c.synonyms), c.open_count))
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
