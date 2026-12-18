import re
from datetime import datetime
from zoneinfo import ZoneInfo

from mipyme_etl.text import clean

BOGOTA = ZoneInfo("America/Bogota")
_OPPORTUNITY_DETAIL = "/Public/Tendering/OpportunityDetail/Index?noticeUID="


def bogota_time(floating: str | None) -> datetime | None:
    """SECOP timestamps carry no offset and are Bogotá local time."""
    if not floating:
        return None
    try:
        return datetime.fromisoformat(floating).replace(tzinfo=BOGOTA)
    except ValueError:
        return None


def category_code(raw: str | None) -> str | None:
    digits = re.sub(r"^V1\.?", "", (raw or "").strip())
    return digits if re.fullmatch(r"\d{8}", digits) else None


def public_link(urlproceso: object) -> str | None:
    """The published link when it opens the opportunity detail; some point at SECOP's login page instead."""
    url = urlproceso.get("url") if isinstance(urlproceso, dict) else None
    return url if url and _OPPORTUNITY_DETAIL in url else None


def entity_code(row: dict) -> str | None:
    """SECOP's entity code, or the entity's NIT when the code is missing."""
    nit = clean(row.get("nit_entidad"))
    return clean(row.get("codigo_entidad")) or (nit and f"nit:{nit}")


def buyer_town(row: dict) -> str | None:
    """The entity's town, or its unit's when the entity's is undefined."""
    return clean(row.get("ciudad_entidad")) or clean(row.get("ciudad_de_la_unidad_de"))
