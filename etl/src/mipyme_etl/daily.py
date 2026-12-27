from dataclasses import dataclass, replace
from datetime import UTC, datetime

from mipyme_etl.catalogue import Catalogue, CategoryNames, catalogue, reference_names
from mipyme_etl.landing import LandingFigures, landing_figures
from mipyme_etl.open_processes import Entity, OpenProcess, open_processes
from mipyme_etl.planned_purchases import PlannedPurchase, planned_purchases
from mipyme_etl.secop import bogota_time
from mipyme_etl.towns import Gazetteer, label


@dataclass(frozen=True)
class DailyTables:
    open_processes: list[OpenProcess]
    planned_purchases: list[PlannedPurchase]
    # The buying entities of both.
    entities: list[Entity]
    catalogue: Catalogue
    landing: LandingFigures
    newest_publication: datetime | None
    # "Department: spelling" of the towns of open processes and planned purchases that Divipola does not list.
    unplaced_towns: list[str]


def build_daily(
    process_rows: list[dict],
    now: datetime,
    names: CategoryNames | None = None,
    town_rows: list[dict] | None = None,
    plan_rows: list[dict] | None = None,
    plan_header_rows: list[dict] | None = None,
    national_entities: set[str] | None = None,
) -> DailyTables:
    """Every output table of the daily load, from the raw dataset rows: the seam the cleaning rules are tested at.

    Towns take Divipola's names, the names the weekly town figures and their coordinates use. The plan dataset does
    not say whether an entity is national, so an entity is national when its open processes say so, or when its
    awarded processes did (national_entities, from the weekly load).
    """
    gazetteer = Gazetteer(town_rows or [])
    unplaced: set[str] = set()

    def placed[Item: (OpenProcess, PlannedPurchase)](item: Item) -> Item:
        town = gazetteer.place(item.entity.department, item.city)
        if town:
            return replace(item, city=town.name)
        # National entities stay off the map, so their towns need no place.
        if item.entity.department and item.city and not item.entity.national:
            unplaced.add(label(item.entity.department, item.city))
        return item

    processes = [placed(p) for p in open_processes(process_rows, now)]
    national = {p.entity.code for p in processes if p.entity.national} | (national_entities or set())
    plans = [
        placed(replace(p, entity=replace(p.entity, national=True)) if p.entity.code in national else p)
        for p in planned_purchases(plan_rows or [], plan_header_rows or [], now)
    ]
    # An entity seen in both keeps what its open processes say about it.
    entities = {p.entity.code: p.entity for p in plans} | {p.entity.code: p.entity for p in processes}
    # Processes of one entity can disagree about it; the database keeps one entity per code, so they all take that one.
    processes = [replace(p, entity=entities[p.entity.code]) for p in processes]
    published = [t for t in (bogota_time(r.get("fecha_de_publicacion_del")) for r in process_rows) if t]
    return DailyTables(
        open_processes=processes,
        planned_purchases=plans,
        entities=sorted(entities.values(), key=lambda e: e.code),
        catalogue=catalogue(
            (p.category[:6] for p in processes if p.category),
            names or reference_names(),
            (code[:6] for p in plans for code in p.categories),
        ),
        landing=landing_figures(processes, now),
        newest_publication=max(published).astimezone(UTC) if published else None,
        unplaced_towns=sorted(unplaced),
    )
