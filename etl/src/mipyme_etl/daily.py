from dataclasses import dataclass, replace
from datetime import UTC, datetime

from mipyme_etl.catalogue import Catalogue, CategoryNames, catalogue, reference_names
from mipyme_etl.landing import LandingFigures, landing_figures
from mipyme_etl.open_processes import Entity, OpenProcess, entities_of, open_processes
from mipyme_etl.secop import bogota_time
from mipyme_etl.towns import Gazetteer, label


@dataclass(frozen=True)
class DailyTables:
    open_processes: list[OpenProcess]
    entities: list[Entity]
    catalogue: Catalogue
    landing: LandingFigures
    newest_publication: datetime | None
    # "Department: spelling" of the open processes' towns that Divipola does not list.
    unplaced_towns: list[str]


def build_daily(
    process_rows: list[dict],
    now: datetime,
    names: CategoryNames | None = None,
    town_rows: list[dict] | None = None,
) -> DailyTables:
    """Every output table of the daily load, from the raw dataset rows: the seam the cleaning rules are tested at.

    Towns take Divipola's names, the names the weekly town figures and their coordinates use.
    """
    gazetteer = Gazetteer(town_rows or [])
    processes, unplaced = [], set()
    for p in open_processes(process_rows, now):
        town = gazetteer.place(p.entity.department, p.city)
        if town:
            p = replace(p, city=town.name)
        # National entities stay off the map, so their towns need no place.
        elif p.entity.department and p.city and not p.entity.national:
            unplaced.add(label(p.entity.department, p.city))
        processes.append(p)
    published = [t for t in (bogota_time(r.get("fecha_de_publicacion_del")) for r in process_rows) if t]
    return DailyTables(
        open_processes=processes,
        entities=entities_of(processes),
        catalogue=catalogue((p.category[:6] for p in processes if p.category), names or reference_names()),
        landing=landing_figures(processes, now),
        newest_publication=max(published).astimezone(UTC) if published else None,
        unplaced_towns=sorted(unplaced),
    )
