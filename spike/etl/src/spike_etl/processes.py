# PROTOTYPE (spike branch, never merged).
import re
from datetime import date, timedelta

from spike_etl.socrata import query, query_all, quote

DATASET = "p6dx-8zbt"

COMPETITIVE_METHODS = {
    "Mínima cuantía": "minima_cuantia",
    "Selección Abreviada de Menor Cuantía": "menor_cuantia",
    "Seleccion Abreviada Menor Cuantia Sin Manifestacion Interes": "menor_cuantia",
    "Selección abreviada subasta inversa": "subasta_inversa",
    "Licitación pública": "licitacion_publica",
    "Licitación pública Obra Publica": "licitacion_publica",
    "Licitación Pública Acuerdo Marco de Precios": "licitacion_publica",
    "Concurso de méritos abierto": "concurso_meritos",
    "Concurso de méritos con precalificación": "concurso_meritos",
}

# Only these columns are requested: no person names, IDs or bank data (CLAUDE.md, personal data).
COLUMNS = [
    "id_del_proceso",
    "entidad",
    "nit_entidad",
    "ordenentidad",
    "departamento_entidad",
    "ciudad_entidad",
    "ciudad_de_la_unidad_de",
    "modalidad_de_contratacion",
    "nombre_del_procedimiento",
    "descripci_n_del_procedimiento",
    "codigo_principal_de_categoria",
    "precio_base",
    "fecha_de_publicacion_del",
    "fecha_de_recepcion_de",
    "estado_del_procedimiento",
    "urlproceso",
]

SAMPLE_WINDOWS_DAYS = [30, 60, 90, 180, 365, 730]
MIN_SAMPLE_PROCESSES = 10_000
MIN_PER_METHOD = 100
MISSING_CITY = {"No Definido", "No Aplica", ""}
BOGOTA_OFFSET = "-05:00"


def competitive_filter() -> str:
    methods = ", ".join(quote(m) for m in COMPETITIVE_METHODS)
    return f"modalidad_de_contratacion in ({methods})"


def published_since(start: date) -> str:
    return f"fecha_de_publicacion_del >= '{start.isoformat()}T00:00:00'"


def counts_by_method(start: date) -> dict[str, int]:
    rows = query(
        DATASET,
        select="modalidad_de_contratacion, count(distinct id_del_proceso) as n",
        where=f"{published_since(start)} AND {competitive_filter()}",
        group="modalidad_de_contratacion",
    )
    counts: dict[str, int] = {}
    for row in rows:
        method = COMPETITIVE_METHODS[row["modalidad_de_contratacion"]]
        counts[method] = counts.get(method, 0) + int(row["n"])
    return counts


def choose_sample_window(today: date) -> tuple[int, dict[str, int]]:
    for days in SAMPLE_WINDOWS_DAYS:
        counts = counts_by_method(today - timedelta(days=days))
        enough_methods = len(counts) == len(set(COMPETITIVE_METHODS.values()))
        if (
            sum(counts.values()) >= MIN_SAMPLE_PROCESSES
            and enough_methods
            and min(counts.values()) >= MIN_PER_METHOD
        ):
            return days, counts
    raise RuntimeError(f"No window up to {SAMPLE_WINDOWS_DAYS[-1]} days meets the sample criteria: {counts}")


def download_sample(start: date) -> list[dict]:
    latest_by_id: dict[str, dict] = {}
    for row in query_all(
        DATASET,
        select=", ".join(COLUMNS),
        where=f"{published_since(start)} AND {competitive_filter()}",
        order="id_del_proceso, fecha_de_publicacion_del",
    ):
        latest_by_id[row["id_del_proceso"]] = row
    return [to_record(row) for row in latest_by_id.values()]


def to_record(row: dict) -> dict:
    city = row.get("ciudad_entidad", "")
    if city in MISSING_CITY:
        city = row.get("ciudad_de_la_unidad_de", "")
    url = (row.get("urlproceso") or {}).get("url")
    return {
        "id": row["id_del_proceso"],
        "entity": row.get("entidad") or "",
        "entity_nit": row.get("nit_entidad"),
        "entity_order": row.get("ordenentidad"),
        "department": row.get("departamento_entidad"),
        "city": None if city in MISSING_CITY else city,
        "method": COMPETITIVE_METHODS[row["modalidad_de_contratacion"]],
        "name": row.get("nombre_del_procedimiento"),
        "description": row.get("descripci_n_del_procedimiento"),
        "unspsc": normalize_unspsc(row.get("codigo_principal_de_categoria")),
        "base_price": float(row["precio_base"]) if row.get("precio_base") else None,
        "published_at": bogota_time(row.get("fecha_de_publicacion_del")),
        "deadline": bogota_time(row.get("fecha_de_recepcion_de")),
        "status": row.get("estado_del_procedimiento"),
        "url": None if not url or "/Login/" in url else url,
    }


def normalize_unspsc(code: str | None) -> str | None:
    digits = re.sub(r"^V1\.?", "", code or "")
    return digits if re.fullmatch(r"\d{8}", digits) else None


def bogota_time(floating: str | None) -> str | None:
    return f"{floating}{BOGOTA_OFFSET}" if floating else None
