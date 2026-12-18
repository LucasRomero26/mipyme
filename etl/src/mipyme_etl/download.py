from datetime import datetime

from mipyme_etl import open_processes, socrata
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
