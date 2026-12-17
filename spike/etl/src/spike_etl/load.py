# PROTOTYPE (spike branch, never merged).
import psycopg

COLUMNS = [
    "id",
    "entity",
    "entity_nit",
    "entity_order",
    "department",
    "city",
    "method",
    "name",
    "description",
    "unspsc",
    "base_price",
    "published_at",
    "deadline",
    "status",
    "url",
]


def replace_processes(conninfo: str, records: list[dict]) -> None:
    # TRUNCATE and COPY share one transaction: readers keep seeing the old rows until the
    # commit, and a failed load rolls back to them. TRUNCATE leaves no dead tuples behind,
    # so measured storage is not inflated by bloat.
    with psycopg.connect(conninfo) as conn:
        with conn.transaction():
            conn.execute("truncate public.spike_processes")
            with conn.cursor().copy(
                f"copy public.spike_processes ({', '.join(COLUMNS)}) from stdin"
            ) as copy:
                for record in records:
                    copy.write_row([record[column] for column in COLUMNS])


def table_sizes(conninfo: str) -> dict[str, int]:
    with psycopg.connect(conninfo) as conn:
        row = conn.execute(
            """select count(*),
                      pg_relation_size('public.spike_processes'),
                      pg_table_size('public.spike_processes'),
                      pg_indexes_size('public.spike_processes'),
                      pg_total_relation_size('public.spike_processes'),
                      pg_database_size(current_database())
                 from public.spike_processes"""
        ).fetchone()
    keys = ["rows", "heap_bytes", "table_bytes", "index_bytes", "total_bytes", "database_bytes"]
    return dict(zip(keys, row))
