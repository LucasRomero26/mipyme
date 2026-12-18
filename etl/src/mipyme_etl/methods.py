from enum import StrEnum

from mipyme_etl.text import match_key


class Method(StrEnum):
    MINIMA_CUANTIA = "minima_cuantia"
    MENOR_CUANTIA = "menor_cuantia"
    SUBASTA_INVERSA = "subasta_inversa"
    LICITACION_PUBLICA = "licitacion_publica"
    CONCURSO_MERITOS = "concurso_meritos"


# Spellings seen in the processes dataset.
SPELLINGS = {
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
# Spellings seen in the plan dataset: capitals without accents, and methods SECOP has since retired.
PLAN_SPELLINGS = {
    "MINIMA CUANTIA": Method.MINIMA_CUANTIA,
    "SELECCION ABREVIADA DE MENOR CUANTIA": Method.MENOR_CUANTIA,
    "SELECCION ABREVIADA DE MENOR CUANTIA SIN MANIFESTACION DE INTERES": Method.MENOR_CUANTIA,
    "SELECCION ABREVIADA CON SUBASTA INVERSA": Method.SUBASTA_INVERSA,
    "LICITACION PUBLICA": Method.LICITACION_PUBLICA,
    "LICITACION PUBLICA (OBRA PUBLICA)": Method.LICITACION_PUBLICA,
    "CONCURSO DE MERITOS ABIERTO": Method.CONCURSO_MERITOS,
    "CONCURSO DE MERITOS ABIERTO (DESCONTINUADO)": Method.CONCURSO_MERITOS,
    "CONCURSO DE MERITOS CON PRECALIFICACION": Method.CONCURSO_MERITOS,
    "CONCURSO DE MERITOS CON PRECALIFICACION (DESCONTINUADO)": Method.CONCURSO_MERITOS,
}
_BY_KEY = {match_key(spelling): method for spelling, method in (SPELLINGS | PLAN_SPELLINGS).items()}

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
# Below this a value is a placeholder, such as the merit contests awarded for 1 peso; it applies to base prices and
# planned values too.
MIN_PRICE = 100_000


def competitive_method(spelling: str | None) -> Method | None:
    """One of the five competitive methods, or None for direct awards, special regimes and anything unknown."""
    return _BY_KEY.get(match_key(spelling)) if spelling else None


def plausible_price(raw: object, method: Method) -> float | None:
    try:
        price = float(raw)
    except (TypeError, ValueError):
        return None
    return price if MIN_PRICE <= price <= MAX_PRICE[method] else None
