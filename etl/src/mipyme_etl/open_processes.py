from dataclasses import dataclass
from datetime import datetime
from typing import Literal

from mipyme_etl.methods import Method, competitive_method, plausible_price
from mipyme_etl.places import department
from mipyme_etl.secop import bogota_time, buyer_town, category_code, entity_code, public_link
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
    "descripci_n_del_procedimiento",
    "codigo_principal_de_categoria",
    "precio_base",
    "fecha_de_publicacion_del",
    "fecha_de_ultima_publicaci",
    "fecha_de_recepcion_de",
    "estado_del_procedimiento",
    "urlproceso",
    "duracion",
    "unidad_de_duracion",
]

# A whitelist: an unknown status is safer hidden than shown as open.
_TAKING_OFFERS = {match_key(status) for status in ("Publicado", "Borrador", "En aprobación", "Aprobado")}


_DURATION_UNITS: dict[str, Literal["day", "month", "year"]] = {"dias": "day", "meses": "month", "anos": "year"}


@dataclass(frozen=True)
class Duration:
    amount: int
    unit: Literal["day", "month", "year"]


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
    duration: Duration | None


def open_processes(rows: list[dict], now: datetime) -> list[OpenProcess]:
    latest: dict[str, dict] = {}
    for row in rows:
        process_id = clean(row.get("id_del_proceso"))
        if process_id and (process_id not in latest or _published(row) >= _published(latest[process_id])):
            latest[process_id] = row
    found = (_to_open_process(row, now) for row in latest.values())
    return sorted((p for p in found if p), key=lambda p: (p.deadline, p.id))


_TITLE_LENGTH = 200


def _title(row: dict) -> str | None:
    """The process name, or its description when the entity typed only the reference (with a phase note) as name."""
    name = clean(row.get("nombre_del_procedimiento"))
    description = clean(row.get("descripci_n_del_procedimiento"))
    if not description or (name and not _only_reference(name, clean(row.get("referencia_del_proceso")))):
        return name
    description = " ".join(description.split())
    if len(description) <= _TITLE_LENGTH:
        return description
    return description[: _TITLE_LENGTH + 1].rsplit(" ", 1)[0].rstrip(" ,;.") + "…"


def _only_reference(name: str, reference: str | None) -> bool:
    """Whether the name is the reference, alone or followed by one trailing note in parentheses (nested ones too)."""
    if not reference:
        return False
    head, _, rest = name.partition("(")
    if match_key(head) != match_key(reference):
        return False
    if not rest:
        return True
    depth = 1
    for i, char in enumerate(rest):
        depth += (char == "(") - (char == ")")
        if depth == 0:
            return not rest[i + 1 :].strip()
    return False


def _published(row: dict) -> str:
    return row.get("fecha_de_ultima_publicaci") or row.get("fecha_de_publicacion_del") or ""


def _to_open_process(row: dict, now: datetime) -> OpenProcess | None:
    method = competitive_method(row.get("modalidad_de_contratacion"))
    deadline = bogota_time(row.get("fecha_de_recepcion_de"))
    status = clean(row.get("estado_del_procedimiento"))
    code = entity_code(row)
    if not method or not deadline or deadline <= now or not status or match_key(status) not in _TAKING_OFFERS:
        return None
    if not code:
        return None
    return OpenProcess(
        id=clean(row["id_del_proceso"]),
        reference=clean(row.get("referencia_del_proceso")),
        name=_title(row),
        entity=Entity(
            code=code,
            name=clean(row.get("entidad")),
            nit=clean(row.get("nit_entidad")),
            national=match_key(row.get("ordenentidad") or "") == "nacional",
            department=department(row.get("departamento_entidad")),
        ),
        city=buyer_town(row),
        method=method,
        category=category_code(row.get("codigo_principal_de_categoria")),
        base_price=plausible_price(row.get("precio_base"), method),
        published_at=bogota_time(row.get("fecha_de_publicacion_del")),
        deadline=deadline,
        url=public_link(row.get("urlproceso")),
        duration=_duration(row.get("duracion"), row.get("unidad_de_duracion")),
    )


def _duration(amount: object, unit: str | None) -> Duration | None:
    """SECOP writes units as "Mes(es)", "día(s)" or "Año(s)"; zero and "No Especificado" mean nobody said."""
    known = _DURATION_UNITS.get(match_key((unit or "").replace("(", "").replace(")", "")))
    try:
        number = int(float(amount))
    except (TypeError, ValueError):
        return None
    return Duration(number, known) if known and number > 0 else None
