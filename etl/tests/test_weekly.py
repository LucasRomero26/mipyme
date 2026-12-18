import pytest
from rows import TOWNS, awarded, awarded_many

from mipyme_etl.weekly import Level, build_weekly


def entity(rows: list[dict], code: str = "700000001"):
    return next(e.competition for e in build_weekly(rows).entities if e.code == code)


@pytest.mark.parametrize(
    ("single", "contracts", "level"),
    [
        (10, 20, Level.LOW),
        (9, 20, Level.LOW),  # exactly 45 %
        (8, 20, Level.SOME),
        (5, 20, Level.SOME),  # exactly 25 %
        (4, 20, Level.HIGH),
        (0, 5, Level.HIGH),
        (4, 4, Level.INSUFFICIENT),  # fewer than 5 contracts, whatever the share
    ],
)
def test_bands_the_single_bidder_share(single, contracts, level):
    assert entity(awarded_many([1] * single + [2] * (contracts - single))).level == level


def test_counts_contracts_single_bidder_ones_and_the_median_bidders_per_entity():
    found = entity(awarded_many([1, 1, 3, 4, 6]))
    assert (found.contracts, found.single_bidder, found.median_bidders, found.level) == (5, 2, 3, Level.SOME)


def test_leaves_out_awarded_processes_with_no_recorded_bidders():
    found = entity(awarded_many([1, 2, 2, 2, 2, 0]) + [awarded(id_del_proceso="blank", proveedores_unicos_con=None)])
    assert (found.contracts, found.single_bidder) == (5, 1)


def test_never_uses_the_bidders_of_processes_not_awarded():
    rows = awarded_many([2, 2, 2, 2, 2]) + awarded_many([1, 1], id_prefix="open", adjudicado="No")
    assert entity(rows).single_bidder == 0


@pytest.mark.parametrize(
    "method", ["Contratación Directa (con ofertas)", "Contratación régimen especial (con ofertas)", "No Definido"]
)
def test_counts_only_competitive_procurement_methods(method):
    rows = awarded_many([2, 2, 2, 2, 2]) + awarded_many([1], id_prefix="direct", modalidad_de_contratacion=method)
    assert entity(rows).contracts == 5


def test_counts_only_processes_published_from_2024_to_2026():
    rows = [
        awarded(id_del_proceso="2023", fecha_de_publicacion_del="2023-12-31T23:00:00.000"),
        awarded(id_del_proceso="2024", fecha_de_publicacion_del="2024-01-01T00:00:00.000"),
        awarded(id_del_proceso="2026", fecha_de_publicacion_del="2026-12-31T23:00:00.000"),
        awarded(id_del_proceso="2027", fecha_de_publicacion_del="2027-01-01T00:00:00.000"),
    ]
    assert entity(rows).contracts == 2


def test_counts_a_process_listed_twice_once():
    rows = [awarded(id_del_proceso="same"), awarded(id_del_proceso="same")]
    assert entity(rows).contracts == 1


def test_names_an_entity_without_code_by_its_nit_like_the_open_processes():
    found = build_weekly([awarded(codigo_entidad=None)]).entities
    assert [e.code for e in found] == ["nit:800000001"]


def test_places_figures_at_the_entity_town_using_the_unit_town_when_the_entity_has_none():
    rows = (
        awarded_many([1, 1, 1], id_prefix="a")
        + awarded_many([2, 3], id_prefix="b", codigo_entidad="700000002", ciudad_entidad="No Definido")
        + awarded_many(
            [1], id_prefix="c", codigo_entidad="700000003", ciudad_entidad="Cali", ciudad_de_la_unidad_de="Cali"
        )
    )
    towns = {
        (t.department, t.city): (t.competition.contracts, t.competition.single_bidder, t.competition.level)
        for t in build_weekly(rows).towns
    }
    assert towns == {
        ("Valle del Cauca", "Buga"): (5, 3, Level.LOW),
        ("Valle del Cauca", "Cali"): (1, 1, Level.INSUFFICIENT),
    }


def test_shows_national_entities_only_at_country_level_not_in_their_town():
    rows = awarded_many([2, 2, 2, 2, 2]) + awarded_many(
        [1, 1], id_prefix="n", codigo_entidad="9", ordenentidad="Nacional"
    )
    tables = build_weekly(rows)
    assert [(t.city, t.competition.contracts) for t in tables.towns] == [("Buga", 5)]
    assert {e.code for e in tables.entities} == {"700000001", "9"}


def test_counts_spelling_variants_of_a_town_as_one_town():
    rows = awarded_many([1, 1, 1], id_prefix="a") + awarded_many([2, 2], id_prefix="b", ciudad_entidad="BUGA ")
    assert [(t.city, t.competition.contracts) for t in build_weekly(rows).towns] == [("Buga", 5)]


def test_leaves_a_process_out_of_the_towns_when_its_town_is_unknown_but_keeps_it_for_its_entity():
    rows = [awarded(ciudad_entidad="No Definido", ciudad_de_la_unidad_de="No Definido")]
    tables = build_weekly(rows)
    assert (len(tables.entities), tables.towns, tables.processes_without_a_town) == (1, [], 1)


def town(rows: list[dict], city: str):
    return next(t for t in build_weekly(rows, TOWNS).towns if t.city == city)


def test_names_each_town_as_divipola_does_and_places_it_at_its_coordinates():
    placed = town(awarded_many([1, 1, 1, 2, 2], ciudad_entidad="BUGA "), "Buga")
    assert (placed.department, placed.latitude, placed.longitude) == ("Valle del Cauca", 3.9009, -76.3008)
    assert placed.competition.contracts == 5


def test_lists_every_divipola_town_even_without_awarded_processes():
    empty = town(awarded_many([1, 1, 1, 2, 2]), "Tuluá")
    assert (empty.competition.contracts, empty.competition.median_bidders, empty.competition.level) == (
        0,
        None,
        Level.INSUFFICIENT,
    )
    assert empty.latitude == 4.0847


def test_places_a_spelling_at_the_only_town_of_its_department():
    placed = town(awarded_many([1], departamento_entidad="Bogotá D.C.", ciudad_entidad="Bogotá"), "Bogotá D.C.")
    assert (placed.competition.contracts, placed.latitude) == (1, 4.3147)


def test_places_a_spelling_at_the_one_town_of_its_department_whose_name_contains_it():
    placed = town(awarded_many([2], departamento_entidad="Nariño", ciudad_entidad="Tumaco"), "San Andrés De Tumaco")
    assert placed.competition.contracts == 1


def test_reports_a_town_it_cannot_place_and_keeps_its_figures_without_coordinates():
    rows = awarded_many([1, 1], departamento_entidad="Nariño", ciudad_entidad="San")
    tables = build_weekly(rows, TOWNS)
    unplaced = next(t for t in tables.towns if t.city == "San")
    assert (unplaced.competition.contracts, unplaced.latitude, unplaced.longitude) == (2, None, None)
    assert tables.unplaced_towns == ["Nariño: San"]


def test_places_a_town_spelled_with_a_damaged_character():
    assert town(awarded_many([1, 2], ciudad_entidad="Tulu\ufffd"), "Tuluá").competition.contracts == 2


def category(rows: list[dict], code: str = "471317"):
    return next(c.competition for c in build_weekly(rows).categories if c.code == code)


def test_counts_each_category_nationwide_across_entities_towns_and_commodities_of_the_class():
    rows = awarded_many([1, 1, 2], "A") + awarded_many(
        [3, 4],
        "B",
        codigo_entidad="700000009",
        ordenentidad="Nacional",
        ciudad_entidad="Bogotá",
        codigo_principal_de_categoria="V1.47131704",
    )
    found = category(rows)
    assert (found.contracts, found.single_bidder, found.median_bidders, found.level) == (5, 2, 2, Level.SOME)


def test_keeps_categories_apart_and_skips_processes_without_a_valid_category():
    rows = (
        awarded_many([1, 1], "A")
        + awarded_many([2], "B", codigo_principal_de_categoria="V1.72103300")
        + awarded_many([1], "C", codigo_principal_de_categoria="sin dato")
    )
    found = {c.code: c.competition.contracts for c in build_weekly(rows).categories}
    assert found == {"471317": 2, "721033": 1}
    assert category(rows).level == Level.INSUFFICIENT
