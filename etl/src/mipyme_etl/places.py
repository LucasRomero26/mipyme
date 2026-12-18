import re

from mipyme_etl.text import match_key

# Colombia's 32 departments and the capital district, named as the web app's region filter names them.
DEPARTMENTS = [
    "Amazonas",
    "Antioquia",
    "Arauca",
    "Atlántico",
    "Bogotá D.C.",
    "Bolívar",
    "Boyacá",
    "Caldas",
    "Caquetá",
    "Casanare",
    "Cauca",
    "Cesar",
    "Chocó",
    "Córdoba",
    "Cundinamarca",
    "Guainía",
    "Guaviare",
    "Huila",
    "La Guajira",
    "Magdalena",
    "Meta",
    "Nariño",
    "Norte de Santander",
    "Putumayo",
    "Quindío",
    "Risaralda",
    "San Andrés, Providencia y Santa Catalina",
    "Santander",
    "Sucre",
    "Tolima",
    "Valle del Cauca",
    "Vaupés",
    "Vichada",
]

_BY_KEY = {match_key(name): name for name in DEPARTMENTS} | {
    match_key("Distrito Capital de Bogotá"): "Bogotá D.C.",
    match_key("Bogotá"): "Bogotá D.C.",
}


DAMAGED = "\ufffd"


def department(spelling: str | None) -> str | None:
    """The app's name for a SECOP department spelling; None when it is undefined or unrecognisable.

    A damaged character (U+FFFD, as in "Atl\ufffdntico") stands for any one letter, so the department still matches.
    """
    if not spelling:
        return None
    if DAMAGED not in spelling:
        return _BY_KEY.get(match_key(spelling))
    pattern = re.compile(".".join(re.escape(match_key(part)) for part in spelling.split(DAMAGED)))
    found = {name for key, name in _BY_KEY.items() if pattern.fullmatch(key)}
    return found.pop() if len(found) == 1 else None
