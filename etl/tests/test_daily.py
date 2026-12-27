from datetime import UTC, datetime

import pytest
from rows import NOW, TOWNS, process

from mipyme_etl.daily import build_daily
from mipyme_etl.open_processes import Duration


def open_ids(rows: list[dict]) -> list[str]:
    return [p.id for p in build_daily(rows, NOW).open_processes]


def test_keeps_a_competitive_process_whose_deadline_has_not_passed():
    assert open_ids([process()]) == ["CO1.REQ.1"]


def test_deadline_is_bogota_local_time():
    # 04:59 in Bogotá is already past at 5:00 a.m.; 05:01 is still open.
    rows = [
        process(id_del_proceso="past", fecha_de_recepcion_de="2026-12-18T04:59:00.000"),
        process(id_del_proceso="future", fecha_de_recepcion_de="2026-12-18T05:01:00.000"),
    ]
    assert open_ids(rows) == ["future"]


@pytest.mark.parametrize(
    "method",
    [
        "Contratación directa",
        "Contratación régimen especial (con ofertas)",
        "No Definido",
        "Solicitud de información a los Proveedores",
    ],
)
def test_drops_non_competitive_methods(method):
    assert open_ids([process(modalidad_de_contratacion=method)]) == []


@pytest.mark.parametrize(
    ("spelling", "method"),
    [
        ("Mínima cuantía", "minima_cuantia"),
        ("Selección Abreviada de Menor Cuantía", "menor_cuantia"),
        ("Seleccion Abreviada Menor Cuantia Sin Manifestacion Interes", "menor_cuantia"),
        ("Selección abreviada subasta inversa", "subasta_inversa"),
        ("Licitación pública", "licitacion_publica"),
        ("Licitación pública Obra Publica", "licitacion_publica"),
        ("Licitación Pública Acuerdo Marco de Precios", "licitacion_publica"),
        ("Concurso de méritos abierto", "concurso_meritos"),
        ("Concurso de méritos con precalificación", "concurso_meritos"),
        ("MINIMA CUANTIA", "minima_cuantia"),
    ],
)
def test_maps_every_competitive_spelling_to_one_of_five_methods(spelling, method):
    [opened] = build_daily([process(modalidad_de_contratacion=spelling)], NOW).open_processes
    assert opened.method == method


@pytest.mark.parametrize("status", ["Cancelado", "Suspendido", "Evaluación", "Adjudicado"])
def test_drops_processes_that_no_longer_take_offers(status):
    assert open_ids([process(estado_del_procedimiento=status)]) == []


def test_keeps_one_row_per_process_preferring_the_latest_publication():
    rows = [
        process(nombre_del_procedimiento="old", fecha_de_ultima_publicaci="2026-12-15T09:00:00.000"),
        process(nombre_del_procedimiento="new", fecha_de_ultima_publicaci="2026-12-16T09:00:00.000"),
    ]
    [opened] = build_daily(rows, NOW).open_processes
    assert opened.name == "new"


def test_uses_the_unit_city_when_the_entity_city_is_undefined():
    [opened] = build_daily([process(ciudad_entidad="No Definido", ciudad_de_la_unidad_de="Tuluá")], NOW).open_processes
    assert opened.city == "Tuluá"


def test_normalises_the_category_code_to_eight_digits():
    [opened] = build_daily([process(codigo_principal_de_categoria="V1.72103300")], NOW).open_processes
    assert opened.category == "72103300"


def test_keeps_the_public_link_only_when_it_opens_the_opportunity_detail():
    login = {"url": "https://community.secop.gov.co/STS/Users/Login/Index?SkinName=CCE"}
    [with_link, without_link] = build_daily(
        [process(), process(id_del_proceso="CO1.REQ.2", urlproceso=login)], NOW
    ).open_processes
    assert with_link.url.endswith("noticeUID=CO1.NTC.1")
    assert without_link.url is None
    assert without_link.reference == "MC-001-2026"


@pytest.mark.parametrize(
    ("method", "price"),
    [
        ("Mínima cuantía", "577000000000000"),
        ("Licitación pública", "577000000000000000"),
        ("Mínima cuantía", "0"),
        ("Mínima cuantía", "1"),
    ],
)
def test_treats_impossible_base_prices_as_unknown(method, price):
    [opened] = build_daily([process(modalidad_de_contratacion=method, precio_base=price)], NOW).open_processes
    assert opened.base_price is None


def test_never_fails_on_damaged_characters():
    [opened] = build_daily(
        [process(entidad="ALCALD\ufffdA DE SANTA M\ufffdNICA", precio_base="abc")], NOW
    ).open_processes
    assert opened.entity.name == "ALCALD\ufffdA DE SANTA M\ufffdNICA"
    assert opened.base_price is None


def test_landing_figures_count_open_processes_and_add_up_known_prices():
    rows = [
        process(id_del_proceso="a", precio_base="45000000"),
        process(id_del_proceso="b", precio_base="55000000"),
        process(id_del_proceso="c", precio_base="577000000000000"),
        process(id_del_proceso="closed", fecha_de_recepcion_de="2026-12-01T09:00:00.000"),
    ]
    landing = build_daily(rows, NOW).landing
    assert landing.open_count == 3
    assert landing.open_value == 100_000_000


def test_features_the_soonest_closing_small_process_with_time_left_to_bid():
    rows = [
        process(id_del_proceso="tomorrow", fecha_de_recepcion_de="2026-12-19T09:00:00.000"),
        process(id_del_proceso="next-week", fecha_de_recepcion_de="2026-12-25T09:00:00.000"),
        process(id_del_proceso="sooner", fecha_de_recepcion_de="2026-12-23T09:00:00.000"),
        process(id_del_proceso="too-big", precio_base="9000000000", fecha_de_recepcion_de="2026-12-21T09:00:00.000"),
    ]
    featured = build_daily(rows, NOW).landing.featured
    assert featured is not None
    assert featured.id == "sooner"


def test_features_nothing_when_no_process_fits():
    assert build_daily([process(precio_base="9000000000")], NOW).landing.featured is None


def test_reports_the_newest_publication_seen():
    rows = [process(fecha_de_publicacion_del="2026-12-10T18:50:33.068"), process(id_del_proceso="b")]
    assert build_daily(rows, NOW).newest_publication == datetime(2026, 12, 15, 14, 0, tzinfo=UTC)


@pytest.mark.parametrize("status", ["Publicado", "Borrador", "En aprobación", "Aprobado"])
def test_keeps_statuses_that_still_take_offers(status):
    assert open_ids([process(estado_del_procedimiento=status)]) == ["CO1.REQ.1"]


def test_flags_national_entities():
    [national, territorial] = build_daily(
        [process(ordenentidad="Nacional"), process(id_del_proceso="CO1.REQ.2", codigo_entidad="700000002")], NOW
    ).open_processes
    assert national.entity.national is True
    assert territorial.entity.national is False


def test_drops_category_codes_that_are_not_eight_digits():
    [opened] = build_daily([process(codigo_principal_de_categoria="V1.7210")], NOW).open_processes
    assert opened.category is None


def test_does_not_feature_processes_too_small_to_be_representative():
    assert build_daily([process(precio_base="5000000")], NOW).landing.featured is None


@pytest.mark.parametrize(
    ("spelling", "department"),
    [
        ("Distrito Capital de Bogotá", "Bogotá D.C."),
        ("Atlántico", "Atlántico"),
        ("SAN ANDRES, PROVIDENCIA Y SANTA CATALINA", "San Andrés, Providencia y Santa Catalina"),
        ("No Definido", None),
        ("Atl\ufffdntico", "Atlántico"),
        ("\ufffd\ufffd", None),
    ],
)
def test_names_departments_as_the_app_does(spelling, department):
    [opened] = build_daily([process(departamento_entidad=spelling)], NOW).open_processes
    assert opened.entity.department == department


def test_lists_each_entity_of_the_open_processes_once():
    rows = [
        process(),
        process(id_del_proceso="CO1.REQ.2"),
        process(id_del_proceso="CO1.REQ.3", codigo_entidad="700000002", entidad="GOBERNACION DE EJEMPLO"),
    ]
    entities = build_daily(rows, NOW).entities
    assert [(e.code, e.name) for e in entities] == [
        ("700000001", "ALCALDIA MUNICIPIO DE EJEMPLO"),
        ("700000002", "GOBERNACION DE EJEMPLO"),
    ]
    assert entities[0].department == "Valle del Cauca"
    assert entities[0].national is False


def test_keeps_the_town_of_each_process_when_units_of_one_entity_differ():
    rows = [
        process(),
        process(id_del_proceso="CO1.REQ.2", ciudad_entidad="No Definido", ciudad_de_la_unidad_de="Tuluá"),
    ]
    assert [p.city for p in build_daily(rows, NOW).open_processes] == ["Buga", "Tuluá"]


def test_falls_back_to_the_entity_nit_when_the_entity_code_is_missing():
    [opened] = build_daily([process(codigo_entidad=None)], NOW).open_processes
    assert opened.entity.code == "nit:800000001"
    assert open_ids([process(codigo_entidad=None, nit_entidad=None)]) == []


def test_names_each_town_as_divipola_does_and_reports_the_towns_it_cannot_place():
    rows = [process(ciudad_entidad="BUGA"), process(id_del_proceso="CO1.REQ.2", ciudad_entidad="Ciudad Perdida")]
    tables = build_daily(rows, NOW, town_rows=TOWNS)
    assert [p.city for p in tables.open_processes] == ["Buga", "Ciudad Perdida"]
    assert tables.unplaced_towns == ["Valle del Cauca: Ciudad Perdida"]


def test_does_not_report_the_towns_of_national_entities_which_stay_off_the_map():
    rows = [process(ordenentidad="Nacional", ciudad_entidad="Ciudad Perdida")]
    assert build_daily(rows, NOW, town_rows=TOWNS).unplaced_towns == []


@pytest.mark.parametrize(
    ("amount", "unit", "duration"),
    [
        ("3", "Mes(es)", Duration(3, "month")),
        ("45", "día(s)", Duration(45, "day")),
        ("1", "Año(s)", Duration(1, "year")),
        ("0", "día(s)", None),
        ("6", "No Especificado", None),
        (None, None, None),
        ("tres", "Mes(es)", None),
    ],
)
def test_reads_the_duration_and_its_unit_or_leaves_it_unknown(amount, unit, duration):
    [opened] = build_daily([process(duracion=amount, unidad_de_duracion=unit)], NOW).open_processes
    assert opened.duration == duration


def names(rows: list[dict]) -> list[str | None]:
    return [p.name for p in build_daily(rows, NOW, town_rows=TOWNS).open_processes]


@pytest.mark.parametrize(
    "name",
    ["MC-001-2026", "mc-001-2026 ", "MC-001-2026 (Manifestación de interés (Menor Cuantía))", "", None],
)
def test_names_a_process_by_its_description_when_its_name_is_only_the_reference(name):
    row = process(nombre_del_procedimiento=name, descripci_n_del_procedimiento="Adquisición de un vehículo 4x4")
    assert names([row]) == ["Adquisición de un vehículo 4x4"]


@pytest.mark.parametrize(
    "name",
    [
        "MC-001-2026 Suministro de aseo",
        "Suministro (lote 2)",
        "MC-001-2026 (lote 1) Suministro de aseo (Presentación de oferta)",
        "(Suministro de aseo)",
    ],
)
def test_keeps_a_real_name_even_when_it_carries_the_reference_or_parentheses(name):
    row = process(nombre_del_procedimiento=name, descripci_n_del_procedimiento="Otra cosa")
    assert names([row]) == [name]


def test_keeps_the_name_when_there_is_no_reference_to_compare_or_no_description():
    no_reference = process(
        referencia_del_proceso=None, nombre_del_procedimiento="X-1", descripci_n_del_procedimiento="Y"
    )
    no_description = process(nombre_del_procedimiento="MC-001-2026", descripci_n_del_procedimiento=None)
    assert names([no_reference, process(id_del_proceso="CO1.REQ.2", nombre_del_procedimiento="MC-001-2026")]) == [
        "X-1",
        "MC-001-2026",
    ]
    assert names([no_description]) == ["MC-001-2026"]


def test_shortens_a_long_description_at_a_whole_word_and_joins_its_lines():
    row = process(nombre_del_procedimiento="MC-001-2026", descripci_n_del_procedimiento="palabras\n  " * 40)
    [name] = names([row])
    assert len(name) <= 201
    assert name.endswith("palabras…")
    assert "\n" not in name and "  " not in name
