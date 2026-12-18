import re
from collections import Counter, defaultdict
from dataclasses import dataclass

from mipyme_etl.methods import SPELLINGS, competitive_method
from mipyme_etl.secop import category_code, entity_code
from mipyme_etl.text import clean, match_key

DATASET = "jbjy-vk9h"

# Only these columns: the supplier's document type and NIT to keep companies alone, and its name to show. Nothing about
# natural persons, legal representatives, supervisors, payment officers or bank accounts is requested.
COLUMNS = [
    "id_contrato",
    "codigo_entidad",
    "nit_entidad",
    "codigo_de_categoria_principal",
    "modalidad_de_contratacion",
    "fecha_de_firma",
    "tipodocproveedor",
    "documento_proveedor",
    "proveedor_adjudicado",
]
COMPANY_DOCUMENT = "NIT"
# A natural person who trades also has a NIT: their cédula and a check digit. A company's NIT has 9 digits and starts
# with 8 or 9, sometimes written with its check digit attached; a cédula has 7 to 10 digits and never that shape.
COMPANY_NIT_PATTERNS = ["8________", "9________", "8_________", "9_________"]
METHODS = list(SPELLINGS)
TOP = 3


@dataclass(frozen=True)
class Winner:
    company: str
    contracts: int


@dataclass(frozen=True)
class FrequentWinners:
    entity: str
    # The UNSPSC family (4 digits).
    family: str
    # The entity's contracts of the family won by companies.
    contracts: int
    winners: list[Winner]


def frequent_winners(rows: list[dict], first_year: int, last_year: int, min_contracts: int) -> list[FrequentWinners]:
    """The companies that won the most competitive contracts of each family with each entity, signed in those years."""
    by_pair: defaultdict[tuple[str, str], Counter[str]] = defaultdict(Counter)
    spellings: defaultdict[str, Counter[str]] = defaultdict(Counter)
    for row in {clean(r.get("id_contrato")): r for r in rows if clean(r.get("id_contrato"))}.values():
        if match_key(row.get("tipodocproveedor") or "") != match_key(COMPANY_DOCUMENT):
            continue
        year = (row.get("fecha_de_firma") or "")[:4]
        entity = entity_code(row)
        category = category_code(row.get("codigo_de_categoria_principal"))
        nit = _company_nit(row.get("documento_proveedor"))
        name = clean(row.get("proveedor_adjudicado"))
        if not (entity and category and nit and name and year.isdigit()):
            continue
        if not competitive_method(row.get("modalidad_de_contratacion")) or not first_year <= int(year) <= last_year:
            continue
        by_pair[(entity, category[:4])][nit] += 1
        spellings[nit][name] += 1
    found = []
    for (entity, family), won in sorted(by_pair.items()):
        total = sum(won.values())
        if total < min_contracts:
            continue
        # A company's most common spelling of its name stands for all of them.
        ranked = sorted(
            (Winner(spellings[nit].most_common(1)[0][0], n) for nit, n in won.items()),
            key=lambda w: (-w.contracts, w.company),
        )
        found.append(FrequentWinners(entity, family, total, ranked[:TOP]))
    return found


def _company_nit(raw: object) -> str | None:
    """A company's NIT without its check digit, so "900000001-7", "9000000017" and "900000001" are one company; None for
    anything shaped like a natural person's cédula."""
    digits = re.sub(r"\D", "", (clean(raw) or "").split("-")[0])
    if len(digits) == 10:
        digits = digits[:9]
    return digits if len(digits) == 9 and digits[0] in "89" else None
