import statistics
from collections import Counter, defaultdict
from dataclasses import dataclass
from enum import StrEnum

from mipyme_etl.methods import Method, competitive_method, plausible_price
from mipyme_etl.places import department
from mipyme_etl.secop import buyer_town, category_code, entity_code
from mipyme_etl.text import clean, match_key
from mipyme_etl.towns import Gazetteer, Town, label
from mipyme_etl.winners import FrequentWinners, frequent_winners

FIRST_YEAR, LAST_YEAR = 2024, 2026
# The landing's "paid last year" figure needs a whole year of awards.
VALUE_YEAR = LAST_YEAR - 1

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
    "codigo_principal_de_categoria",
    "fecha_de_publicacion_del",
    "adjudicado",
    "proveedores_unicos_con",
    "valor_total_adjudicacion",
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
    median_bidders: float | None
    level: Level


def competition(bidders: list[int]) -> Competition:
    single = sum(1 for b in bidders if b == 1)
    median = statistics.median(bidders) if bidders else None
    return Competition(len(bidders), single, median, competition_level(single, len(bidders)))


@dataclass(frozen=True)
class EntityCompetition:
    code: str
    competition: Competition


@dataclass(frozen=True)
class CategoryCompetition:
    code: str
    competition: Competition


@dataclass(frozen=True)
class ReferencePrice:
    # A category (6 digits), or a family (4 digits) for categories with too few contracts of their own.
    code: str
    method: Method
    contracts: int
    p25: int
    median: int
    p75: int


def reference_price(code: str, method: Method, values: list[float]) -> ReferencePrice | None:
    """Medians and percentiles rather than means, since a few huge contracts would drag a mean. None is insufficient
    data."""
    if len(values) < MIN_CONTRACTS:
        return None
    p25, median, p75 = statistics.quantiles(values, n=4, method="inclusive")
    return ReferencePrice(code, method, len(values), round(p25), round(median), round(p75))


@dataclass(frozen=True)
class NationalFigures:
    competition: Competition
    value_year: int
    # The plausible awarded values of the competitive processes published that year.
    awarded_value: float


@dataclass(frozen=True)
class TownCompetition:
    department: str
    city: str
    # None for a town Divipola does not list: it appears in the list but not on the map.
    latitude: float | None
    longitude: float | None
    competition: Competition


@dataclass(frozen=True)
class WeeklyTables:
    entities: list[EntityCompetition]
    # Nationwide, national entities included: the market for one category across the country.
    categories: list[CategoryCompetition]
    towns: list[TownCompetition]
    # Per category and per family, each with its procurement method; only those with enough contracts.
    prices: list[ReferencePrice]
    winners: list[FrequentWinners]
    national: NationalFigures
    # Processes of local entities counted for their entity but left off the towns, for an unknown department or town.
    processes_without_a_town: int
    # "Department: spelling" of the towns with figures that Divipola does not list.
    unplaced_towns: list[str]


_TownKey = tuple[str, str, bool]


@dataclass(frozen=True)
class _Awarded:
    entity: str
    national: bool
    department: str | None
    city: str | None
    # The UNSPSC class (6 digits), the level a business searches by.
    category: str | None
    # Zero when SECOP recorded none: still a real award with a real value.
    bidders: int
    method: Method
    year: int
    value: float | None


def build_weekly(
    awarded_rows: list[dict], town_rows: list[dict] | None = None, contract_rows: list[dict] | None = None
) -> WeeklyTables:
    """The historical indicators, from the awarded processes, Divipola's towns and the electronic contracts: the seam
    the competition, price and winner rules are tested at. Every Divipola town is listed, so the map can place open
    processes in towns with no awards yet."""
    gazetteer = Gazetteer(town_rows or [])
    # Placed towns are keyed by their Divipola name, the others by their spelling's match key.
    listed: dict[_TownKey, Town] = {(t.department, t.name, True): t for t in gazetteer.towns}
    by_entity: defaultdict[str, list[int]] = defaultdict(list)
    by_category: defaultdict[str, list[int]] = defaultdict(list)
    by_price: defaultdict[tuple[str, Method], list[float]] = defaultdict(list)
    bidders: list[int] = []
    awarded_value = 0.0
    by_town: defaultdict[_TownKey, list[int]] = defaultdict(list)
    spellings: defaultdict[_TownKey, Counter[str]] = defaultdict(Counter)
    without_a_town = 0
    for p in _awarded(awarded_rows):
        if p.value:
            if p.category:
                by_price[(p.category, p.method)].append(p.value)
                by_price[(p.category[:4], p.method)].append(p.value)
            if p.year == VALUE_YEAR:
                awarded_value += p.value
        # Awarded with zero bidders is a data error (about 3 % of awards), not a process nobody bid for.
        if not p.bidders:
            continue
        bidders.append(p.bidders)
        by_entity[p.entity].append(p.bidders)
        if p.category:
            by_category[p.category].append(p.bidders)
        # A national entity buys for the whole country, so its own town would distort that town's figures.
        if p.national:
            continue
        if not p.department or not p.city:
            without_a_town += 1
            continue
        placed = gazetteer.place(p.department, p.city)
        key: _TownKey = (p.department, placed.name, True) if placed else (p.department, match_key(p.city), False)
        by_town[key].append(p.bidders)
        spellings[key][p.city] += 1
    towns = sorted(
        (
            _town_competition(key, listed.get(key), spellings[key], by_town.get(key, []))
            for key in by_town.keys() | listed
        ),
        key=lambda t: (t.department, t.city),
    )
    return WeeklyTables(
        entities=[EntityCompetition(code, competition(b)) for code, b in sorted(by_entity.items())],
        categories=[CategoryCompetition(code, competition(b)) for code, b in sorted(by_category.items())],
        towns=towns,
        prices=[
            price
            for (code, method), values in sorted(by_price.items())
            if (price := reference_price(code, method, values))
        ],
        winners=frequent_winners(contract_rows or [], FIRST_YEAR, LAST_YEAR, MIN_CONTRACTS),
        national=NationalFigures(competition(bidders), VALUE_YEAR, awarded_value),
        processes_without_a_town=without_a_town,
        unplaced_towns=[label(t.department, t.city) for t in towns if t.latitude is None],
    )


def _town_competition(key: _TownKey, town: Town | None, spellings: Counter[str], bidders: list[int]) -> TownCompetition:
    if town:
        return TownCompetition(town.department, town.name, town.latitude, town.longitude, competition(bidders))
    return TownCompetition(key[0], spellings.most_common(1)[0][0], None, None, competition(bidders))


def _awarded(rows: list[dict]) -> list[_Awarded]:
    """One entry per competitive process awarded and published 2024 to 2026.

    Open processes are left out: their bidder columns stay at zero until the award.
    """
    found: dict[str, _Awarded] = {}
    for row in rows:
        process_id = clean(row.get("id_del_proceso"))
        code = entity_code(row)
        year = (row.get("fecha_de_publicacion_del") or "")[:4]
        if not process_id or not code or match_key(row.get("adjudicado") or "") != "si":
            continue
        method = competitive_method(row.get("modalidad_de_contratacion"))
        if not method or not year.isdigit():
            continue
        if FIRST_YEAR <= int(year) <= LAST_YEAR:
            found[process_id] = _Awarded(
                code,
                match_key(row.get("ordenentidad") or "") == "nacional",
                department(row.get("departamento_entidad")),
                buyer_town(row),
                _category_class(row.get("codigo_principal_de_categoria")),
                _count(row.get("proveedores_unicos_con")),
                method,
                int(year),
                plausible_price(row.get("valor_total_adjudicacion"), method),
            )
    return list(found.values())


def _category_class(raw: str | None) -> str | None:
    code = category_code(raw)
    return code[:6] if code else None


def _count(raw: object) -> int:
    try:
        return int(float(raw))
    except (TypeError, ValueError):
        return 0
