import re
from dataclasses import dataclass

from mipyme_etl.places import DAMAGED
from mipyme_etl.text import clean, match_key

DATASET = "pqwj-3fi4"
COLUMNS = ["iddepto", "nommpio", "mpiolatitud", "mpiolongitud"]
COORDINATE_DECIMALS = 4  # about 11 m

# Divipola names departments by their DANE code.
DEPARTMENTS_BY_CODE = {
    "05": "Antioquia",
    "08": "Atlántico",
    "11": "Bogotá D.C.",
    "13": "Bolívar",
    "15": "Boyacá",
    "17": "Caldas",
    "18": "Caquetá",
    "19": "Cauca",
    "20": "Cesar",
    "23": "Córdoba",
    "25": "Cundinamarca",
    "27": "Chocó",
    "41": "Huila",
    "44": "La Guajira",
    "47": "Magdalena",
    "50": "Meta",
    "52": "Nariño",
    "54": "Norte de Santander",
    "63": "Quindío",
    "66": "Risaralda",
    "68": "Santander",
    "70": "Sucre",
    "73": "Tolima",
    "76": "Valle del Cauca",
    "81": "Arauca",
    "85": "Casanare",
    "86": "Putumayo",
    "88": "San Andrés, Providencia y Santa Catalina",
    "91": "Amazonas",
    "94": "Guainía",
    "95": "Guaviare",
    "97": "Vaupés",
    "99": "Vichada",
}


@dataclass(frozen=True)
class Town:
    department: str
    name: str
    latitude: float
    longitude: float


class Gazetteer:
    """Colombia's towns as MinSalud's Divipola names and places them, for naming and mapping SECOP's town spellings."""

    def __init__(self, divipola_rows: list[dict]):
        self.towns = sorted(filter(None, map(_town, divipola_rows)), key=lambda t: (t.department, t.name))
        self._by_department: dict[str, list[tuple[str, str, Town]]] = {}
        for town in self.towns:
            self._by_department.setdefault(town.department, []).append((match_key(town.name), _words(town.name), town))
        # The weekly run asks once per awarded process, so each spelling is matched once.
        self._placed: dict[tuple[str | None, str | None], Town | None] = {}

    def place(self, department: str | None, spelling: str | None) -> Town | None:
        """The town a SECOP spelling names within its department, or None when no single town fits."""
        asked = (department, spelling)
        if asked not in self._placed:
            self._placed[asked] = self._match(self._by_department.get(department or "", []), spelling or "")
        return self._placed[asked]

    def _match(self, candidates: list[tuple[str, str, Town]], spelling: str) -> Town | None:
        key = match_key(spelling)
        if not candidates or not key:
            return None
        if DAMAGED in spelling:
            # A damaged character stands for any one letter, as for departments.
            pattern = re.compile(".".join(re.escape(match_key(part)) for part in spelling.split(DAMAGED)))
            return _single(t for k, _, t in candidates if pattern.fullmatch(k))
        exact = [t for k, _, t in candidates if k == key]
        if exact:
            return exact[0]
        # Bogotá is its district's only town, whatever SECOP calls it.
        if len(candidates) == 1:
            return candidates[0][2]
        # SECOP often shortens a name Divipola gives in full, as Tumaco for San Andrés de Tumaco.
        words = _words(spelling)
        return _single(t for _, w, t in candidates if words in w)


def label(department: str, city: str) -> str:
    """How the run reports name a town."""
    return f"{department}: {city}"


def _single(towns) -> Town | None:
    found = list(towns)
    return found[0] if len(found) == 1 else None


def _words(text: str) -> str:
    """The text's words in match-key form, space-separated and padded, so that containment means whole words."""
    return " " + " ".join(filter(None, (match_key(w) for w in text.split()))) + " "


def _town(row: dict) -> Town | None:
    department = DEPARTMENTS_BY_CODE.get((clean(row.get("iddepto")) or "").zfill(2))
    name = clean(row.get("nommpio"))
    try:
        latitude, longitude = float(row["mpiolatitud"]), float(row["mpiolongitud"])
    except (KeyError, TypeError, ValueError):
        return None
    if not department or not name:
        return None
    return Town(department, name, round(latitude, COORDINATE_DECIMALS), round(longitude, COORDINATE_DECIMALS))
