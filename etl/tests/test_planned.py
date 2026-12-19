from datetime import UTC, date, datetime

import pytest
from rows import NOW, TOWNS, plan_header, plan_item, process

from mipyme_etl.daily import build_daily
from mipyme_etl.methods import Method
from mipyme_etl.planned_purchases import plan_window


def planned(items: list[dict], headers: list[dict] | None = None, processes: list[dict] | None = None):
    tables = build_daily(
        processes or [], NOW, town_rows=TOWNS, plan_rows=items, plan_header_rows=headers or [plan_header()]
    )
    return tables.planned_purchases


def ids(items: list[dict]) -> list[str]:
    return [p.id for p in planned(items)]


def test_keeps_a_competitive_item_expected_from_this_month_on_with_no_process_yet():
    [p] = planned([plan_item(fecha_esperada_de_inicio="Diciembre", annio="2026")])
    assert (p.id, p.month, p.method, p.name) == (
        "MarketplaceCO1",
        date(2026, 12, 1),
        Method.MINIMA_CUANTIA,
        "SUMINISTRO DE ELEMENTOS DE ASEO",
    )


def test_drops_items_expected_before_this_month():
    assert ids([plan_item(fecha_esperada_de_inicio="Noviembre", annio="2026")]) == []


def test_drops_items_expected_after_next_year():
    assert ids([plan_item(annio="2028", fecha_esperada_de_inicio="Enero")]) == []


@pytest.mark.parametrize("month", ["No Definido", "", "Mes 13"])
def test_drops_items_without_a_month_name(month):
    assert ids([plan_item(fecha_esperada_de_inicio=month)]) == []


def test_reads_month_names_whatever_their_case_or_accents():
    assert [p.month for p in planned([plan_item(fecha_esperada_de_inicio="SEPTIEMBRE")])] == [date(2027, 9, 1)]


@pytest.mark.parametrize(
    ("spelling", "method"),
    [
        ("SELECCION ABREVIADA CON SUBASTA INVERSA", Method.SUBASTA_INVERSA),
        ("SELECCION ABREVIADA DE MENOR CUANTIA", Method.MENOR_CUANTIA),
        ("SELECCION ABREVIADA DE MENOR CUANTIA SIN MANIFESTACION DE INTERES", Method.MENOR_CUANTIA),
        ("LICITACION PUBLICA (OBRA PUBLICA)", Method.LICITACION_PUBLICA),
        ("CONCURSO DE MERITOS ABIERTO (DESCONTINUADO)", Method.CONCURSO_MERITOS),
        ("CONCURSO DE MERITOS CON PRECALIFICACION (DESCONTINUADO)", Method.CONCURSO_MERITOS),
    ],
)
def test_maps_every_competitive_plan_spelling(spelling, method):
    assert [p.method for p in planned([plan_item(modalidad=spelling)])] == [method]


@pytest.mark.parametrize(
    "spelling",
    [
        "CONTRATACION DIRECTA",
        "CONTRATACION REGIMEN ESPECIAL (CON OFERTAS)",
        "No Definido",
        "SOLICITUD DE INFORMACION A LOS PROVEEDORES",
    ],
)
def test_drops_non_competitive_and_undefined_methods(spelling):
    assert ids([plan_item(modalidad=spelling)]) == []


def test_drops_items_whose_process_is_already_published():
    assert ids([plan_item(procesos_relacionados="CO1.REQ.12345")]) == []


def test_normalises_codes_and_lists_an_item_in_every_sector_it_touches():
    [p] = planned([plan_item(categorias_unspsc="V1.47131700; 72101500,47131800, x")])
    assert p.categories == ("47131700", "72101500", "47131800")
    assert p.sectors == ("47", "72")


def test_drops_items_with_no_valid_code():
    assert ids([plan_item(categorias_unspsc="No Definido")]) == []


def test_keeps_one_row_per_item():
    assert ids([plan_item(), plan_item()]) == ["MarketplaceCO1"]


def test_places_the_item_at_the_town_of_its_plan_with_divipola_names():
    headers = [plan_header(departamento_paa="Distrito Capital de Bogotá", municipio_paa="Bogotá")]
    [p] = planned([plan_item()], headers)
    assert (p.entity.department, p.city) == ("Bogotá D.C.", "Bogotá D.C.")


def test_repairs_place_names_read_with_the_wrong_encoding():
    headers = [plan_header(departamento_paa="Valle del Cauca", municipio_paa="Tulu\u00c3\u00a1")]
    [p] = planned([plan_item()], headers)
    assert p.city == "Tuluá"


def test_leaves_an_item_without_a_place_when_its_plan_has_none():
    [p] = planned([plan_item()], [plan_header(departamento_paa="No definido", municipio_paa="No definido")])
    assert (p.entity.department, p.city) == (None, None)


def test_reports_plan_towns_divipola_does_not_list():
    tables = build_daily(
        [],
        NOW,
        town_rows=TOWNS,
        plan_rows=[plan_item()],
        plan_header_rows=[plan_header(municipio_paa="Ciudad Perdida")],
    )
    assert tables.unplaced_towns == ["Valle del Cauca: Ciudad Perdida"]


def test_drops_impossible_estimated_values():
    [p] = planned([plan_item(valor_total_esperado="577000000000000000")])
    assert p.estimated_value is None


def test_flags_an_entity_as_national_when_its_open_processes_say_so():
    processes = [process(codigo_entidad="700100200", ordenentidad="Nacional")]
    [p] = planned([plan_item()], processes=processes)
    assert p.entity.national


def test_flags_an_entity_as_national_when_the_history_says_so_even_with_no_open_process():
    # The weekly load knows every entity that awarded processes from 2024 to 2026, national or not.
    tables = build_daily(
        [],
        NOW,
        town_rows=TOWNS,
        plan_rows=[plan_item()],
        plan_header_rows=[plan_header()],
        national_entities={"700100200"},
    )
    [p] = tables.planned_purchases
    assert p.entity.national
    assert [e.national for e in tables.entities] == [True]


def test_lists_plan_entities_and_their_categories_for_the_catalogue():
    tables = build_daily(
        [], NOW, town_rows=TOWNS, plan_rows=[plan_item(categorias_unspsc="72101500")], plan_header_rows=[plan_header()]
    )
    assert [e.code for e in tables.entities] == ["700100200"]
    assert [(c.code, c.open_count) for c in tables.catalogue.categories] == [("721015", 0)]


def test_repairs_bytes_that_arrived_as_lone_surrogates():
    # "Á" is C3 81, and Windows-1252 has no character for 81.
    headers = [plan_header(departamento_paa="Bol\u00c3\u00advar", municipio_paa="Cartagena")]
    [p] = planned([plan_item()], headers)
    assert p.entity.department == "Bolívar"
    [p] = planned([plan_item(nombre_entidad="DIRECCI\u00c3\u201cN DE TR\u00c3\udc81NSITO")])
    assert p.entity.name == "DIRECCIÓN DE TRÁNSITO"


def test_marks_a_lone_surrogate_it_cannot_repair_as_a_damaged_character():
    [p] = planned([plan_item(nombre_entidad="ALCALD\udc8dA MUNICIPAL")])
    assert p.entity.name == "ALCALD\ufffdA MUNICIPAL"


def test_leaves_correct_text_alone():
    [p] = planned([plan_item(nombre_entidad="SÃO PAULO – ÁREA ÉTNICA")])
    assert p.entity.name == "SÃO PAULO – ÁREA ÉTNICA"


def test_the_window_starts_in_this_month_in_bogota():
    # 3:00 a.m. UTC on 1 December is still 30 November in Bogotá.
    assert plan_window(datetime(2026, 12, 1, 3, 0, tzinfo=UTC)) == (date(2026, 11, 1), date(2027, 12, 1))


def test_the_window_moves_on_with_the_new_year():
    assert plan_window(datetime(2027, 1, 2, 12, 0, tzinfo=UTC)) == (date(2027, 1, 1), date(2028, 12, 1))
