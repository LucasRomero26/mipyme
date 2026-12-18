import statistics
from collections import Counter, defaultdict
from dataclasses import dataclass
from enum import StrEnum

from mipyme_etl.methods import competitive_method
from mipyme_etl.places import department
from mipyme_etl.secop import buyer_town, entity_code
from mipyme_etl.text import clean, match_key

FIRST_YEAR, LAST_YEAR = 2024, 2026

# Only these columns are requested: no supplier names or ids, since suppliers can be natural persons.
COLUMNS = [
    "id_del_proceso",
    "codigo_entidad",
    "nit_entidad",
    "ordenentidad",
    "departamento_entidad",
    "ciudad_entidad",
    "ciudad_de_la_unidad_de",
    "modalidad_de_contratacion",
    "fecha_de_publicacion_del",
    "adjudicado",
    "proveedores_unicos_con",
]

MIN_CONTRACTS = 5
LOW_SHARE, SOME_SHARE = 0.45, 0.25


class Level(StrEnum):
    LOW = "low"
    SOME = "some"
    HIGH = "high"
    INSUFFICIENT = "insufficient"


def competition_level(single_bidder: int, contracts: int) -> Level:
    if contracts < MIN_CONTRACTS:
        return Level.INSUFFICIENT
    share = single_bidder / contracts
    return Level.LOW if share >= LOW_SHARE else Level.SOME if share >= SOME_SHARE else Level.HIGH


@dataclass(frozen=True)
class Competition:
    contracts: int
    single_bidder: int
    median_bidders: float
    level: Level


def competition(bidders: list[int]) -> Competition:
    single = sum(1 for b in bidders if b == 1)
    return Competition(len(bidders), single, statistics.median(bidders), competition_level(single, len(bidders)))


@dataclass(frozen=True)
class EntityCompetition:
    code: str
    competition: Competition


@dataclass(frozen=True)
class TownCompetition:
    department: str
    city: str
    competition: Competition


@dataclass(frozen=True)
class WeeklyTables:
    entities: list[EntityCompetition]
    towns: list[TownCompetition]
    # Processes of local entities counted for their entity but left off the towns, for an unknown department or town.
    unplaced: int


@dataclass(frozen=True)
class _Awarded:
    entity: str
    national: bool
    department: str | None
    city: str | None
    bidders: int


def build_weekly(awarded_rows: list[dict]) -> WeeklyTables:
    """The historical indicators, from the awarded processes: the seam the competition rules are tested at."""
    processes = _awarded(awarded_rows)
    by_entity: defaultdict[str, list[int]] = defaultdict(list)
    by_town: defaultdict[tuple[str, str], list[int]] = defaultdict(list)
    spellings: defaultdict[tuple[str, str], Counter[str]] = defaultdict(Counter)
    unplaced = 0
    for p in processes:
        by_entity[p.entity].append(p.bidders)
        # A national entity buys for the whole country, so its own town would distort that town's figures.
        if p.national:
            continue
        if p.department and p.city:
            town = (p.department, match_key(p.city))
            by_town[town].append(p.bidders)
            spellings[town][p.city] += 1
        else:
            unplaced += 1
    return WeeklyTables(
        entities=[EntityCompetition(code, competition(b)) for code, b in sorted(by_entity.items())],
        towns=sorted(
            (
                TownCompetition(dep, spellings[(dep, key)].most_common(1)[0][0], competition(b))
                for (dep, key), b in by_town.items()
            ),
            key=lambda t: (t.department, t.city),
        ),
        unplaced=unplaced,
    )


def _awarded(rows: list[dict]) -> list[_Awarded]:
    """One entry per competitive process awarded with at least one recorded bidder, published 2024 to 2026.

    Open processes are left out: their bidder columns stay at zero until the award.
    """
    found: dict[str, _Awarded] = {}
    for row in rows:
        process_id = clean(row.get("id_del_proceso"))
        code = entity_code(row)
        year = (row.get("fecha_de_publicacion_del") or "")[:4]
        if not process_id or not code or match_key(row.get("adjudicado") or "") != "si":
            continue
        if not competitive_method(row.get("modalidad_de_contratacion")) or not year.isdigit():
            continue
        bidders = _count(row.get("proveedores_unicos_con"))
        # Awarded with zero bidders is a data error (about 3 % of awards), not a process nobody bid for.
        if FIRST_YEAR <= int(year) <= LAST_YEAR and bidders:
            found[process_id] = _Awarded(
                code,
                match_key(row.get("ordenentidad") or "") == "nacional",
                department(row.get("departamento_entidad")),
                buyer_town(row),
                bidders,
            )
    return list(found.values())


def _count(raw: object) -> int:
    try:
        return int(float(raw))
    except (TypeError, ValueError):
        return 0
