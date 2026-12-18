import re
from datetime import datetime
from zoneinfo import ZoneInfo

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
