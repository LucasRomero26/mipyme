import statistics
from collections.abc import Callable, Iterable

from rows import TOWNS, awarded, awarded_many

from mipyme_etl.citizen import ALL_SECTORS, BUCKETS, CitizenCount
from mipyme_etl.methods import Method
from mipyme_etl.weekly import build_weekly


def capped(bidders: Iterable[int]) -> list[int]:
    return [min(b, BUCKETS) for b in bidders]


def figures(counts: Iterable[CitizenCount]) -> tuple[int, int, float | None]:
    """Contracts, single-bidder contracts and median bidders, from summed histograms as the browser computes them."""
    histogram = [0] * BUCKETS
    for c in counts:
        histogram = [a + b for a, b in zip(histogram, c.bidders, strict=True)]
    values = [bucket + 1 for bucket, n in enumerate(histogram) for _ in range(n)]
    return sum(histogram), histogram[0], statistics.median(values) if values else None


def direct(bidders: list[int]) -> tuple[int, int, float]:
    return len(bidders), bidders.count(1), statistics.median(capped(bidders))


def slice_of(rows: list[dict], sector: str = ALL_SECTORS, keep: Callable[[CitizenCount], bool] = lambda c: True):
    return [c for c in build_weekly(rows, TOWNS).citizen if c.sector == sector and keep(c)]


# Buga and Tuluá in Valle del Cauca, Bogotá elsewhere, a national entity, two sectors, three years and two methods.
MIXED = [
    *awarded_many([1, 1, 2, 3, 7], id_prefix="buga-a"),
    *awarded_many([1, 2, 2], id_prefix="buga-b", codigo_entidad="700000002", fecha_de_publicacion_del="2024-05-01"),
    *awarded_many([4, 1, 5], id_prefix="tulua", codigo_entidad="700000003", ciudad_entidad="Tuluá"),
    *awarded_many(
        [1, 1, 3],
        id_prefix="bogota",
        codigo_entidad="700000004",
        departamento_entidad="Bogotá D.C.",
        ciudad_entidad="Bogotá",
        modalidad_de_contratacion="Licitación pública",
        codigo_principal_de_categoria="V1.72101500",
    ),
    *awarded_many(
        [2, 6, 1, 1],
        id_prefix="national",
        codigo_entidad="700000009",
        ordenentidad="Nacional",
        departamento_entidad="Bogotá D.C.",
        ciudad_entidad="Bogotá",
        fecha_de_publicacion_del="2026-02-01",
    ),
]


def test_counts_bidders_per_entity_town_year_and_method_in_five_buckets():
    found = slice_of(awarded_many([1, 1, 2, 3, 4, 5, 9]))
    assert [(c.entity, c.department, c.city, c.year, c.method, c.bidders) for c in found] == [
        ("700000001", "Valle del Cauca", "Buga", 2025, Method.MINIMA_CUANTIA, (2, 1, 1, 1, 2))
    ]


def test_aggregating_towns_gives_the_town_figures():
    tables = build_weekly(MIXED, TOWNS)
    for town in (t for t in tables.towns if t.competition.contracts):
        counts = [
            c
            for c in tables.citizen
            if c.sector == ALL_SECTORS and (c.department, c.city) == (town.department, town.city)
        ]
        contracts, single, _ = figures(counts)
        assert (contracts, single) == (town.competition.contracts, town.competition.single_bidder)
    buga = [c for c in tables.citizen if c.sector == ALL_SECTORS and c.city == "Buga"]
    assert figures(buga) == direct([1, 1, 2, 3, 7, 1, 2, 2])


def test_a_local_process_without_a_town_counts_for_its_department():
    rows = [
        *awarded_many([1, 2], id_prefix="buga"),
        *awarded_many([1, 3], id_prefix="nowhere", ciudad_entidad="No Definido", ciudad_de_la_unidad_de="No Definido"),
    ]
    valle = slice_of(rows, keep=lambda c: c.department == "Valle del Cauca")
    assert figures(valle) == direct([1, 2, 1, 3])
    assert [c.city for c in valle if c.city is None] == [None]


def test_aggregating_a_department_gives_the_figures_of_its_local_entities():
    valle = slice_of(MIXED, keep=lambda c: c.department == "Valle del Cauca")
    assert figures(valle) == direct([1, 1, 2, 3, 7, 1, 2, 2, 4, 1, 5])


def test_shows_national_entities_only_at_country_level():
    national = slice_of(MIXED, keep=lambda c: c.entity == "700000009")
    assert {(c.department, c.city) for c in national} == {(None, None)}
    assert figures(slice_of(MIXED))[0] == build_weekly(MIXED, TOWNS).national.competition.contracts


def test_a_sector_slice_counts_only_that_sectors_processes():
    assert figures(slice_of(MIXED, "72")) == direct([1, 1, 3])
    assert figures(slice_of(MIXED, "47")) == direct([1, 1, 2, 3, 7, 1, 2, 2, 4, 1, 5, 2, 6, 1, 1])


def test_filtering_a_slice_by_method_or_year_gives_the_figures_of_those_processes():
    tender = slice_of(MIXED, keep=lambda c: c.method == Method.LICITACION_PUBLICA)
    assert figures(tender) == direct([1, 1, 3])
    in_2024 = slice_of(MIXED, keep=lambda c: c.year == 2024)
    assert figures(in_2024) == direct([1, 2, 2])


def test_leaves_out_processes_without_bidders_and_those_without_a_category_from_the_sector_slices():
    rows = [
        *awarded_many([1, 0, 2]),
        awarded(id_del_proceso="no-category", codigo_principal_de_categoria=None),
    ]
    assert figures(slice_of(rows)) == direct([1, 2, 1])
    assert figures(slice_of(rows, "47")) == direct([1, 2])


def test_names_each_entity_as_secop_spells_it_most_often():
    rows = [
        *awarded_many([1, 2], entidad="ALCALDIA MUNICIPAL DE BUGA"),
        awarded(id_del_proceso="other", entidad="Alcaldía de Buga"),
        *awarded_many([1], id_prefix="n", codigo_entidad="700000009", ordenentidad="Nacional", entidad="MINISTERIO"),
    ]
    entities = {e.code: e for e in build_weekly(rows, TOWNS).citizen_entities}
    assert (entities["700000001"].name, entities["700000001"].national) == ("ALCALDIA MUNICIPAL DE BUGA", False)
    assert (entities["700000009"].name, entities["700000009"].national) == ("MINISTERIO", True)


def test_names_each_sector_with_counts_in_both_languages():
    sectors = {s.code: s for s in build_weekly(MIXED, TOWNS).citizen_sectors}
    assert set(sectors) == {"47", "72"}
    assert sectors["47"].es and sectors["47"].en
