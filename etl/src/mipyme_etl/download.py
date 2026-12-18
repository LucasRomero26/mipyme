from datetime import datetime

from mipyme_etl import open_processes, planned_purchases, socrata, towns, weekly, winners
from mipyme_etl.methods import PLAN_SPELLINGS, SPELLINGS
from mipyme_etl.secop import BOGOTA


def open_process_rows(now: datetime) -> list[dict]:
    """Every row whose offer deadline is still ahead; the core decides which of them are competitive and open."""
    local_now = now.astimezone(BOGOTA).replace(tzinfo=None).isoformat(timespec="seconds")
    return list(
        socrata.query_all(
            open_processes.DATASET,
            select=", ".join(open_processes.COLUMNS),
            where=f"fecha_de_recepcion_de > '{local_now}'",
            order="id_del_proceso, :id",
        )
    )


def awarded_rows() -> list[dict]:
    """Every awarded competitive process published from 2024 to 2026; the core applies the remaining rules."""
    methods = _quoted(list(SPELLINGS))
    return list(
        socrata.query_all(
            open_processes.DATASET,
            select=", ".join(weekly.COLUMNS),
            where=(
                f"adjudicado = 'Si' AND fecha_de_publicacion_del >= '{weekly.FIRST_YEAR}-01-01T00:00:00'"
                f" AND fecha_de_publicacion_del < '{weekly.LAST_YEAR + 1}-01-01T00:00:00'"
                f" AND modalidad_de_contratacion in ({methods})"
            ),
            order="id_del_proceso, :id",
        )
    )


def contract_rows() -> list[dict]:
    """Every competitive contract signed with a company from 2024 to 2026. The core applies the same rules again, so the
    filter here only keeps the download small and natural persons' documents out of it."""
    nit_shapes = " OR ".join(f"documento_proveedor like '{p}'" for p in winners.COMPANY_NIT_PATTERNS)
    return list(
        socrata.query_all(
            winners.DATASET,
            select=", ".join(winners.COLUMNS),
            where=(
                f"tipodocproveedor = '{winners.COMPANY_DOCUMENT}'"
                f" AND fecha_de_firma >= '{weekly.FIRST_YEAR}-01-01T00:00:00'"
                f" AND fecha_de_firma < '{weekly.LAST_YEAR + 1}-01-01T00:00:00'"
                f" AND modalidad_de_contratacion in ({_quoted(winners.METHODS)})"
                f" AND ({nit_shapes})"
            ),
            order="id_contrato, :id",
        )
    )


def town_rows() -> list[dict]:
    """Every town in Divipola, with its department code and coordinates (about 1,100 rows)."""
    return list(socrata.query_all(towns.DATASET, select=", ".join(towns.COLUMNS), order=":id"))


def _quoted(values: list[str]) -> str:
    return ", ".join("'" + value.replace("'", "''") + "'" for value in values)


def plan_rows(now: datetime) -> list[dict]:
    """Competitive plan items with no process yet, expected from this month to the end of next year."""
    first, last = planned_purchases.plan_window(now)
    # As tolerant as the core: month names in any case, and no related process written as null or "No Definido".
    months = _quoted([name.upper() for name in planned_purchases.MONTHS[first.month - 1 :]])
    later_years = _quoted([str(year) for year in range(first.year + 1, last.year + 1)])
    return list(
        socrata.query_all(
            planned_purchases.DATASET,
            select=", ".join(planned_purchases.COLUMNS),
            where=(
                f"modalidad in ({_quoted(list(PLAN_SPELLINGS))})"
                " AND (procesos_relacionados IS NULL OR upper(procesos_relacionados) = 'NO DEFINIDO')"
                f" AND ((annio = '{first.year}' AND upper(fecha_esperada_de_inicio) in ({months}))"
                f" OR annio in ({later_years}))"
            ),
            order=":id",
        )
    )


def plan_header_rows(now: datetime) -> list[dict]:
    """Where the entity behind each plan of this year and next is."""
    first, last = planned_purchases.plan_window(now)
    years = _quoted([str(year) for year in range(first.year, last.year + 1)])
    return list(
        socrata.query_all(
            planned_purchases.HEADER_DATASET,
            select=", ".join(planned_purchases.HEADER_COLUMNS),
            where=f"anno in ({years})",
            order=":id",
        )
    )
