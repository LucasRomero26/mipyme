from enum import StrEnum

from mipyme_etl.text import match_key


class Method(StrEnum):
    MINIMA_CUANTIA = "minima_cuantia"
    MENOR_CUANTIA = "menor_cuantia"
    SUBASTA_INVERSA = "subasta_inversa"
    LICITACION_PUBLICA = "licitacion_publica"
    CONCURSO_MERITOS = "concurso_meritos"


# Spellings seen in the processes dataset; the plan dataset writes the same names in capitals without accents.
_SPELLINGS = {
    "Mínima cuantía": Method.MINIMA_CUANTIA,
    "Selección Abreviada de Menor Cuantía": Method.MENOR_CUANTIA,
    "Seleccion Abreviada Menor Cuantia Sin Manifestacion Interes": Method.MENOR_CUANTIA,
    "Selección abreviada subasta inversa": Method.SUBASTA_INVERSA,
    "Licitación pública": Method.LICITACION_PUBLICA,
    "Licitación pública Obra Publica": Method.LICITACION_PUBLICA,
    "Licitación Pública Acuerdo Marco de Precios": Method.LICITACION_PUBLICA,
    "Concurso de méritos abierto": Method.CONCURSO_MERITOS,
    "Concurso de méritos con precalificación": Method.CONCURSO_MERITOS,
}
_BY_KEY = {match_key(spelling): method for spelling, method in _SPELLINGS.items()}

# Above these base prices a value is a data-entry error, not a real process. The legal ceilings are about 140 million
# pesos for mínima cuantía and 1,400 million for menor cuantía at the largest entities; the caps leave a wide margin.
# The other methods have no legal ceiling and are capped well above the largest public works ever tendered.
MAX_PRICE = {
    Method.MINIMA_CUANTIA: 500_000_000,
    Method.MENOR_CUANTIA: 5_000_000_000,
    Method.SUBASTA_INVERSA: 1_000_000_000_000,
    Method.LICITACION_PUBLICA: 10_000_000_000_000,
    Method.CONCURSO_MERITOS: 1_000_000_000_000,
}


def competitive_method(spelling: str | None) -> Method | None:
    """One of the five competitive methods, or None for direct awards, special regimes and anything unknown."""
    return _BY_KEY.get(match_key(spelling)) if spelling else None


def plausible_price(raw: object, method: Method) -> float | None:
    try:
        price = float(raw)
    except (TypeError, ValueError):
        return None
    return price if 0 < price <= MAX_PRICE[method] else None
