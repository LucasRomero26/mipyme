from dataclasses import dataclass
from datetime import datetime

from mipyme_etl.methods import Method, competitive_method, plausible_price
from mipyme_etl.places import department
from mipyme_etl.secop import bogota_time, category_code, public_link
from mipyme_etl.text import clean, match_key

DATASET = "p6dx-8zbt"

# Only these columns are requested: nothing about natural persons, legal representatives or bank accounts.
COLUMNS = [
    "id_del_proceso",
    "referencia_del_proceso",
    "entidad",
    "codigo_entidad",
    "nit_entidad",
    "ordenentidad",
    "departamento_entidad",
    "ciudad_entidad",
    "ciudad_de_la_unidad_de",
    "modalidad_de_contratacion",
    "nombre_del_procedimiento",
    "codigo_principal_de_categoria",
    "precio_base",
    "fecha_de_publicacion_del",
    "fecha_de_ultima_publicaci",
    "fecha_de_recepcion_de",
    "estado_del_procedimiento",
    "urlproceso",
]

# A whitelist: an unknown status is safer hidden than shown as open.
_TAKING_OFFERS = {match_key(status) for status in ("Publicado", "Borrador", "En aprobación", "Aprobado")}


@dataclass(frozen=True)
class Entity:
    code: str
    name: str | None
    nit: str | None
    national: bool
    department: str | None


@dataclass(frozen=True)
class OpenProcess:
    id: str
    reference: str | None
    name: str | None
    entity: Entity
    # Per process: a unit of the entity may sit in another town than the entity itself.
    city: str | None
    method: Method
    category: str | None
    base_price: float | None
    published_at: datetime | None
    deadline: datetime
    url: str | None


def open_processes(rows: list[dict], now: datetime) -> list[OpenProcess]:
    latest: dict[str, dict] = {}
    for row in rows:
        process_id = clean(row.get("id_del_proceso"))
        if process_id and (process_id not in latest or _published(row) >= _published(latest[process_id])):
            latest[process_id] = row
    found = (_to_open_process(row, now) for row in latest.values())
    return sorted((p for p in found if p), key=lambda p: (p.deadline, p.id))


def _published(row: dict) -> str:
    return row.get("fecha_de_ultima_publicaci") or row.get("fecha_de_publicacion_del") or ""


def _to_open_process(row: dict, now: datetime) -> OpenProcess | None:
    method = competitive_method(row.get("modalidad_de_contratacion"))
    deadline = bogota_time(row.get("fecha_de_recepcion_de"))
    status = clean(row.get("estado_del_procedimiento"))
    nit = clean(row.get("nit_entidad"))
    entity_code = clean(row.get("codigo_entidad")) or (nit and f"nit:{nit}")
    if not method or not deadline or deadline <= now or not status or match_key(status) not in _TAKING_OFFERS:
        return None
    if not entity_code:
        return None
    return OpenProcess(
        id=clean(row["id_del_proceso"]),
        reference=clean(row.get("referencia_del_proceso")),
        name=clean(row.get("nombre_del_procedimiento")),
        entity=Entity(
            code=entity_code,
            name=clean(row.get("entidad")),
            nit=nit,
            national=match_key(row.get("ordenentidad") or "") == "nacional",
            department=department(row.get("departamento_entidad")),
        ),
        city=clean(row.get("ciudad_entidad")) or clean(row.get("ciudad_de_la_unidad_de")),
        method=method,
        category=category_code(row.get("codigo_principal_de_categoria")),
        base_price=plausible_price(row.get("precio_base"), method),
        published_at=bogota_time(row.get("fecha_de_publicacion_del")),
        deadline=deadline,
        url=public_link(row.get("urlproceso")),
    )


def entities_of(processes: list[OpenProcess]) -> list[Entity]:
    """One row per buying entity of the open processes."""
    return sorted({p.entity.code: p.entity for p in processes}.values(), key=lambda e: e.code)
