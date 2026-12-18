from dataclasses import dataclass
from datetime import UTC, datetime

from mipyme_etl.catalogue import Catalogue, CategoryNames, catalogue, reference_names
from mipyme_etl.landing import LandingFigures, landing_figures
from mipyme_etl.open_processes import Entity, OpenProcess, entities_of, open_processes
from mipyme_etl.secop import bogota_time


@dataclass(frozen=True)
class DailyTables:
    open_processes: list[OpenProcess]
    entities: list[Entity]
    catalogue: Catalogue
    landing: LandingFigures
    newest_publication: datetime | None


def build_daily(process_rows: list[dict], now: datetime, names: CategoryNames | None = None) -> DailyTables:
    """Every output table of the daily load, from the raw dataset rows: the seam the cleaning rules are tested at."""
    processes = open_processes(process_rows, now)
    published = [t for t in (bogota_time(r.get("fecha_de_publicacion_del")) for r in process_rows) if t]
    return DailyTables(
        open_processes=processes,
        entities=entities_of(processes),
        catalogue=catalogue((p.category[:6] for p in processes if p.category), names or reference_names()),
        landing=landing_figures(processes, now),
        newest_publication=max(published).astimezone(UTC) if published else None,
    )
