from collections import Counter, defaultdict
from dataclasses import dataclass

from mipyme_etl.catalogue import reference_names
from mipyme_etl.methods import Method

# The citizen view's slices: the whole market, or one sector (2 digits).
ALL_SECTORS = "all"
# Bidders per process counted as 1, 2, 3, 4, or 5 or more: enough for the single-bidder share and the median.
BUCKETS = 5


@dataclass(frozen=True)
class CitizenCount:
    """Additive counts the browser sums into towns, departments and the country under any filter."""

    sector: str
    entity: str
    # The town as the town indicators name it. A national entity has neither and counts only for the whole country;
    # a local process whose town is unknown keeps its department.
    department: str | None
    city: str | None
    year: int
    method: Method
    bidders: tuple[int, ...]


@dataclass(frozen=True)
class CitizenEntity:
    code: str
    name: str | None
    national: bool


@dataclass(frozen=True)
class CitizenSector:
    code: str
    es: str
    en: str


_CountKey = tuple[str, str, str | None, str | None, int, Method]


class CitizenTally:
    """Collects the citizen view's counts while the weekly build walks the awarded processes."""

    def __init__(self) -> None:
        self._counts: defaultdict[_CountKey, list[int]] = defaultdict(lambda: [0] * BUCKETS)
        self._names: defaultdict[str, Counter[str]] = defaultdict(Counter)
        self._national: dict[str, bool] = {}

    def add(
        self,
        entity: str,
        name: str | None,
        national: bool,
        town: tuple[str, str | None] | None,
        category: str | None,
        year: int,
        method: Method,
        bidders: int,
    ) -> None:
        department, city = town or (None, None)
        bucket = min(bidders, BUCKETS) - 1
        for sector in (ALL_SECTORS, category[:2]) if category else (ALL_SECTORS,):
            self._counts[(sector, entity, department, city, year, method)][bucket] += 1
        if name:
            self._names[entity][name] += 1
        self._national[entity] = national

    def counts(self) -> list[CitizenCount]:
        return [
            CitizenCount(*key, bidders=tuple(histogram))
            for key, histogram in sorted(self._counts.items(), key=lambda item: _sort_key(item[0]))
        ]

    def entities(self) -> list[CitizenEntity]:
        return [
            CitizenEntity(code, self._names[code].most_common(1)[0][0] if self._names[code] else None, national)
            for code, national in sorted(self._national.items())
        ]

    def sectors(self) -> list[CitizenSector]:
        names = reference_names()
        codes = sorted({key[0] for key in self._counts} - {ALL_SECTORS})
        return [
            CitizenSector(code, names.es[code], names.en.get(code, names.es[code]))
            for code in codes
            if code in names.es
        ]


def _sort_key(key: _CountKey) -> tuple:
    sector, entity, department, city, year, method = key
    return sector, entity, department or "", city or "", year, method.value
