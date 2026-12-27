import json
from datetime import UTC, datetime

import psycopg

from mipyme_etl.alerts import Profile
from mipyme_etl.daily import DailyTables
from mipyme_etl.open_processes import OpenProcess
from mipyme_etl.weekly import Competition, WeeklyTables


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


def national_entities(conninfo: str) -> set[str]:
    """The entities the last weekly load found national; empty before the first one."""
    with psycopg.connect(conninfo) as conn:
        return {code for (code,) in conn.execute("select code from public.citizen_entities where national")}


def replace_daily(conninfo: str, tables: DailyTables, loaded_at: datetime) -> set[str]:
    """Replaces the daily tables and returns the ids of the open processes the previous load had."""
    # One transaction replaces the daily tables and the load log together, so a failed run rolls back to the previous
    # load. TRUNCATE locks the tables until the commit: a reader waits and then sees the whole new load, never part of
    # it. Only the ISR rebuilds the ETL itself triggers after the commit read these tables. TRUNCATE also leaves no
    # dead rows to bloat storage.
    landing = tables.landing
    with psycopg.connect(conninfo) as conn, conn.transaction():
        previous = {process_id for (process_id,) in conn.execute("select id from public.open_processes")}
        conn.execute(
            """truncate public.landing_figures, public.entities, public.open_processes, public.planned_purchases,
                        public.categories"""
        )
        with conn.cursor().copy("copy public.entities (code, name, nit, national, department) from stdin") as copy:
            for e in tables.entities:
                copy.write_row((e.code, e.name, e.nit, e.national, e.department))
        with conn.cursor().copy(
            """copy public.open_processes
               (id, reference, name, entity_code, city, method, category, base_price, published_at, deadline, url,
                duration_amount, duration_unit)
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
                        p.duration and p.duration.amount,
                        p.duration and p.duration.unit,
                    )
                )
        # One row per sector an item touches, so each sector's file reads its own rows.
        with conn.cursor().copy(
            """copy public.planned_purchases
               (sector, id, name, entity_code, city, method, categories, estimated_value, month)
               from stdin"""
        ) as copy:
            for p in tables.planned_purchases:
                for sector in p.sectors:
                    copy.write_row(
                        (
                            sector,
                            p.id,
                            p.name,
                            p.entity.code,
                            p.city,
                            p.method.value,
                            list(p.categories),
                            p.estimated_value,
                            p.month,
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
    return previous


def alert_profiles(conn: psycopg.Connection) -> list[Profile]:
    """The profiles with alerts on whose account has confirmed its email, read as the tables' owner."""
    rows = conn.execute(
        """select p.account_id, u.email, p.category, p.region, p.amount, p.low_only, p.lang
           from public.search_profiles p join auth."user" u on u.id = p.account_id
           where p.alerts and u."emailVerified"
           order by p.account_id"""
    )
    return [Profile(*row) for row in rows]


def entity_levels(conn: psycopg.Connection) -> dict[str, str]:
    """The competition level of every entity with awarded processes, from the last weekly load."""
    return dict(conn.execute("select code, level from public.entity_indicators").fetchall())


def record_alert(conn: psycopg.Connection, account: str) -> None:
    conn.execute("update public.search_profiles set last_alert_at = now() where account_id = %s", (account,))


def _figures(c: Competition) -> tuple:
    return (c.contracts, c.single_bidder, c.median_bidders, c.level.value)


def replace_weekly(conninfo: str, tables: WeeklyTables, loaded_at: datetime) -> None:
    # Same single-transaction swap as the daily load.
    with psycopg.connect(conninfo) as conn, conn.transaction():
        conn.execute(
            """truncate public.entity_indicators, public.category_indicators, public.town_indicators,
                        public.reference_prices, public.frequent_winners, public.national_figures,
                        public.citizen_counts, public.citizen_entities, public.citizen_sectors"""
        )
        with conn.cursor().copy(
            "copy public.entity_indicators (code, contracts, single_bidder, median_bidders, level) from stdin"
        ) as copy:
            for e in tables.entities:
                copy.write_row((e.code, *_figures(e.competition)))
        with conn.cursor().copy(
            "copy public.category_indicators (category, contracts, single_bidder, median_bidders, level) from stdin"
        ) as copy:
            for c in tables.categories:
                copy.write_row((c.code, *_figures(c.competition)))
        with conn.cursor().copy(
            """copy public.town_indicators
                 (department, city, latitude, longitude, contracts, single_bidder, median_bidders, level)
               from stdin"""
        ) as copy:
            for t in tables.towns:
                copy.write_row((t.department, t.city, t.latitude, t.longitude, *_figures(t.competition)))
        with conn.cursor().copy(
            "copy public.reference_prices (code, method, contracts, p25, median, p75) from stdin"
        ) as copy:
            for p in tables.prices:
                copy.write_row((p.code, p.method.value, p.contracts, p.p25, p.median, p.p75))
        with conn.cursor().copy(
            "copy public.frequent_winners (entity, family, contracts, rank, company, won) from stdin"
        ) as copy:
            for w in tables.winners:
                for rank, winner in enumerate(w.winners, start=1):
                    copy.write_row((w.entity, w.family, w.contracts, rank, winner.company, winner.contracts))
        with conn.cursor().copy(
            "copy public.citizen_counts (sector, entity, department, city, year, method, bidders) from stdin"
        ) as copy:
            for c in tables.citizen:
                copy.write_row((c.sector, c.entity, c.department, c.city, c.year, c.method.value, list(c.bidders)))
        with conn.cursor().copy("copy public.citizen_entities (code, name, national) from stdin") as copy:
            for e in tables.citizen_entities:
                copy.write_row((e.code, e.name, e.national))
        with conn.cursor().copy("copy public.citizen_sectors (code, name_es, name_en) from stdin") as copy:
            for s in tables.citizen_sectors:
                copy.write_row((s.code, s.es, s.en))
        national = tables.national
        conn.execute(
            """insert into public.national_figures (contracts, single_bidder, value_year, awarded_value)
               values (%s, %s, %s, %s)""",
            (
                national.competition.contracts,
                national.competition.single_bidder,
                national.value_year,
                national.awarded_value,
            ),
        )
        conn.execute(
            """insert into public.load_log (kind, loaded_at) values ('weekly', %s)
               on conflict (kind) do update set loaded_at = excluded.loaded_at""",
            (loaded_at,),
        )
