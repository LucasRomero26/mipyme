from datetime import datetime

from mipyme_etl import open_processes, socrata, towns, weekly
from mipyme_etl.methods import SPELLINGS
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
    methods = ", ".join("'" + spelling.replace("'", "''") + "'" for spelling in SPELLINGS)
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


def town_rows() -> list[dict]:
    """Every town in Divipola, with its department code and coordinates (about 1,100 rows)."""
    return list(socrata.query_all(towns.DATASET, select=", ".join(towns.COLUMNS), order=":id"))
