"""Raw dataset rows shaped like the SECOP II API returns them, shared by the ETL tests."""

from datetime import UTC, datetime

NOW = datetime(2026, 12, 18, 10, 0, tzinfo=UTC)  # 5:00 a.m. in Bogotá


def process(**overrides) -> dict:
    row = {
        "id_del_proceso": "CO1.REQ.1",
        "referencia_del_proceso": "MC-001-2026",
        "entidad": "ALCALDIA MUNICIPIO DE EJEMPLO",
        "codigo_entidad": "700000001",
        "nit_entidad": "800000001",
        "ordenentidad": "Territorial",
        "departamento_entidad": "Valle del Cauca",
        "ciudad_entidad": "Buga",
        "ciudad_de_la_unidad_de": "Buga",
        "modalidad_de_contratacion": "Mínima cuantía",
        "nombre_del_procedimiento": "Suministro de elementos de aseo",
        "codigo_principal_de_categoria": "V1.47131700",
        "precio_base": "45000000",
        "fecha_de_publicacion_del": "2026-12-15T09:00:00.000",
        "fecha_de_ultima_publicaci": "2026-12-15T09:00:00.000",
        "fecha_de_recepcion_de": "2026-12-22T09:00:00.000",
        "estado_del_procedimiento": "Publicado",
        "urlproceso": {
            "url": "https://community.secop.gov.co/Public/Tendering/OpportunityDetail/Index?noticeUID=CO1.NTC.1"
        },
        "duracion": "3",
        "unidad_de_duracion": "Mes(es)",
    }
    row.update(overrides)
    return row


def awarded(**overrides) -> dict:
    row = {
        "id_del_proceso": "CO1.REQ.100",
        "codigo_entidad": "700000001",
        "nit_entidad": "800000001",
        "ordenentidad": "Territorial",
        "departamento_entidad": "Valle del Cauca",
        "ciudad_entidad": "Buga",
        "ciudad_de_la_unidad_de": "Buga",
        "modalidad_de_contratacion": "Mínima cuantía",
        "fecha_de_publicacion_del": "2025-03-10T09:00:00.000",
        "codigo_principal_de_categoria": "V1.47131700",
        "adjudicado": "Si",
        "proveedores_unicos_con": "1",
        "valor_total_adjudicacion": "30000000",
    }
    row.update(overrides)
    return row


def awarded_many(bidders: list[int], id_prefix: str = "P", **overrides) -> list[dict]:
    """One awarded process per bidder count, with distinct ids."""
    return [
        awarded(id_del_proceso=f"{id_prefix}{i}", proveedores_unicos_con=str(n), **overrides)
        for i, n in enumerate(bidders)
    ]


def awarded_values(values: list[str | None], id_prefix: str = "V", **overrides) -> list[dict]:
    """One awarded process per awarded value, with distinct ids."""
    return [
        awarded(id_del_proceso=f"{id_prefix}{i}", valor_total_adjudicacion=v, **overrides) for i, v in enumerate(values)
    ]


def divipola(department_code: str, name: str, latitude: str = "4.0", longitude: str = "-74.0") -> dict:
    return {"iddepto": department_code, "nommpio": name, "mpiolatitud": latitude, "mpiolongitud": longitude}


TOWNS = [
    divipola("76", "Buga", "3.9009452001", "-76.3008"),
    divipola("76", "Tuluá", "4.0847", "-76.1954"),
    divipola("11", "Bogotá D.C.", "4.3146717270", "-74.1807600679"),
    divipola("52", "San Andrés De Tumaco", "1.8", "-78.8"),
    divipola("52", "San Bernardo", "1.5", "-77.0"),
    divipola("52", "San Lorenzo", "1.6", "-77.2"),
]


def plan_item(**overrides) -> dict:
    """A row of the plan detail dataset (9sue-ezhx), shaped like the real ones."""
    return {
        "id": "MarketplaceCO1",
        "id_paa_encabezado": "CO1.APP.1",
        "descripcion": "SUMINISTRO DE ELEMENTOS DE ASEO",
        "fecha_esperada_de_inicio": "Febrero",
        "annio": "2027",
        "valor_total_esperado": "45000000",
        "modalidad": "MINIMA CUANTIA",
        "categorias_unspsc": "47131700",
        "procesos_relacionados": "No Definido",
        "codigo_entidad": "700100200",
        "nombre_entidad": "ALCALDIA MUNICIPAL DE BUGA",
        "nit_entidad": "891380033",
    } | overrides


def plan_header(**overrides) -> dict:
    """A row of the plan header dataset (b6m4-qgqv): where the entity that made the plan is."""
    return {
        "identificador_unico": "CO1.APP.1",
        "departamento_paa": "Valle del Cauca",
        "municipio_paa": "Buga",
    } | overrides


def contract(**overrides) -> dict:
    row = {
        "id_contrato": "CO1.PCCNTR.100",
        "codigo_entidad": "700000001",
        "nit_entidad": "800000001",
        "codigo_de_categoria_principal": "V1.47131805",
        "modalidad_de_contratacion": "Mínima cuantía",
        "fecha_de_firma": "2025-04-02T10:00:00.000",
        "tipodocproveedor": "NIT",
        "documento_proveedor": "900000001",
        "proveedor_adjudicado": "ASEO TOTAL SAS",
    }
    row.update(overrides)
    return row


def contracts_won(company: str, nit: str, count: int, **overrides) -> list[dict]:
    """`count` contracts won by one company, with distinct ids."""
    return [
        contract(id_contrato=f"{nit}-{i}", documento_proveedor=nit, proveedor_adjudicado=company, **overrides)
        for i in range(count)
    ]
