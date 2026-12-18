from dataclasses import dataclass
from datetime import date, datetime

from mipyme_etl.methods import Method, competitive_method, plausible_price
from mipyme_etl.open_processes import Entity
from mipyme_etl.places import department
from mipyme_etl.secop import BOGOTA, category_code, entity_code
from mipyme_etl.text import clean, match_key

DATASET = "9sue-ezhx"
HEADER_DATASET = "b6m4-qgqv"

# The officials' contact columns are left out: they are read only for one item's detail page.
COLUMNS = [
    "id",
    "id_paa_encabezado",
    "descripcion",
    "fecha_esperada_de_inicio",
    "annio",
    "valor_total_esperado",
    "modalidad",
    "categorias_unspsc",
    "procesos_relacionados",
    "codigo_entidad",
    "nombre_entidad",
    "nit_entidad",
]
# The plan detail has no place; its header names the department and town of the entity that made the plan.
HEADER_COLUMNS = ["identificador_unico", "departamento_paa", "municipio_paa"]

MONTHS = [
    "Enero",
    "Febrero",
    "Marzo",
    "Abril",
    "Mayo",
    "Junio",
    "Julio",
    "Agosto",
    "Septiembre",
    "Octubre",
    "Noviembre",
    "Diciembre",
]
_MONTH_BY_KEY = {match_key(name): number for number, name in enumerate(MONTHS, start=1)}

# The plans of next year are published through January; later years are not planned yet.
PLAN_YEARS_AHEAD = 1


@dataclass(frozen=True)
class PlannedPurchase:
    id: str
    name: str | None
    entity: Entity
    city: str | None
    method: Method
    # Every 8-digit code the item lists; the item belongs to the sector of each.
    categories: tuple[str, ...]
    estimated_value: float | None
    # The first day of the month the process is expected to open.
    month: date

    @property
    def sectors(self) -> tuple[str, ...]:
        return tuple(dict.fromkeys(code[:2] for code in self.categories))


def plan_window(now: datetime) -> tuple[date, date]:
    """The first and last months a planned purchase may be expected in: from this month to the end of next year."""
    today = now.astimezone(BOGOTA)
    return date(today.year, today.month, 1), date(today.year + PLAN_YEARS_AHEAD, 12, 1)


def planned_purchases(rows: list[dict], header_rows: list[dict], now: datetime) -> list[PlannedPurchase]:
    places = {clean(h.get("identificador_unico")): h for h in header_rows}
    first, last = plan_window(now)
    found: dict[str, PlannedPurchase] = {}
    for row in rows:
        item = _to_planned(row, places.get(clean(row.get("id_paa_encabezado"))) or {})
        if item and first <= item.month <= last:
            found.setdefault(item.id, item)
    return sorted(found.values(), key=lambda p: (p.month, p.id))


def _to_planned(row: dict, header: dict) -> PlannedPurchase | None:
    item_id = clean(row.get("id"))
    method = competitive_method(row.get("modalidad"))
    month = _month(row.get("annio"), row.get("fecha_esperada_de_inicio"))
    code = entity_code(row)
    categories = _categories(row.get("categorias_unspsc"))
    if not item_id or not method or not month or not code or not categories or clean(row.get("procesos_relacionados")):
        return None
    return PlannedPurchase(
        id=item_id,
        name=clean(row.get("descripcion")),
        entity=Entity(
            code=code,
            name=clean(row.get("nombre_entidad")),
            nit=clean(row.get("nit_entidad")),
            national=False,
            department=department(clean(header.get("departamento_paa"))),
        ),
        city=clean(header.get("municipio_paa")),
        method=method,
        categories=categories,
        estimated_value=plausible_price(row.get("valor_total_esperado"), method),
        month=month,
    )


def _month(year: object, name: object) -> date | None:
    number = _MONTH_BY_KEY.get(match_key(clean(name) or ""))
    try:
        return date(int(str(year)), number, 1) if number else None
    except ValueError:
        return None


def _categories(raw: object) -> tuple[str, ...]:
    parts = str(raw or "").replace(";", ",").split(",")
    return tuple(dict.fromkeys(code for code in (category_code(part) for part in parts) if code))
