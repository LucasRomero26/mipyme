from rows import awarded, awarded_many, awarded_values

from mipyme_etl.methods import Method
from mipyme_etl.weekly import build_weekly

MILLION = 1_000_000


def prices(rows: list[dict]) -> dict[tuple[str, Method], tuple[int, int, int, int]]:
    return {(p.code, p.method): (p.contracts, p.p25, p.median, p.p75) for p in build_weekly(rows).prices}


def millions(*values: int) -> list[str]:
    return [str(v * MILLION) for v in values]


def test_gives_the_median_and_usual_range_of_a_category_and_method():
    found = prices(awarded_values(millions(10, 20, 30, 40, 50)))
    assert found[("471317", Method.MINIMA_CUANTIA)] == (5, 20 * MILLION, 30 * MILLION, 40 * MILLION)


def test_keeps_each_procurement_method_apart():
    rows = awarded_values(millions(10, 20, 30, 40, 50)) + awarded_values(
        millions(900, 1000, 1100, 1200, 1300), "L", modalidad_de_contratacion="Licitación pública"
    )
    found = prices(rows)
    assert found[("471317", Method.MINIMA_CUANTIA)][2] == 30 * MILLION
    assert found[("471317", Method.LICITACION_PUBLICA)][2] == 1100 * MILLION


def test_drops_impossible_values_before_the_percentiles():
    # Above the mínima cuantía cap, below the floor, zero, missing and unreadable values are all left out.
    rows = awarded_values(millions(10, 20, 30, 40, 50) + ["600000000", "1", "0", None, "abc"])
    assert prices(rows)[("471317", Method.MINIMA_CUANTIA)][0] == 5


def test_counts_awards_with_no_recorded_bidders_for_the_price():
    rows = awarded_values(millions(10, 20, 30, 40), proveedores_unicos_con="0") + [
        awarded(id_del_proceso="one", valor_total_adjudicacion=str(50 * MILLION))
    ]
    assert prices(rows)[("471317", Method.MINIMA_CUANTIA)][0] == 5
    assert build_weekly(rows).categories[0].competition.contracts == 1


def test_a_category_under_five_contracts_has_no_price_but_its_family_does():
    rows = awarded_values(millions(10, 20, 30)) + awarded_values(
        millions(40, 50), "F", codigo_principal_de_categoria="V1.47131801"
    )
    found = prices(rows)
    assert ("471317", Method.MINIMA_CUANTIA) not in found
    assert ("471318", Method.MINIMA_CUANTIA) not in found
    assert found[("4713", Method.MINIMA_CUANTIA)] == (5, 20 * MILLION, 30 * MILLION, 40 * MILLION)


def test_a_family_under_five_contracts_has_no_price_either():
    assert prices(awarded_values(millions(10, 20, 30, 40))) == {}


def test_gives_the_national_single_bidder_share_and_the_value_awarded_last_full_year():
    rows = awarded_many([1, 1, 2, 3], valor_total_adjudicacion=str(10 * MILLION)) + [
        awarded(id_del_proceso="2024", fecha_de_publicacion_del="2024-05-01T00:00:00.000"),
        awarded(id_del_proceso="no-bidders", proveedores_unicos_con="0"),
    ]
    national = build_weekly(rows).national
    assert (national.competition.contracts, national.competition.single_bidder) == (5, 3)
    assert (national.value_year, national.awarded_value) == (2025, 70 * MILLION)
