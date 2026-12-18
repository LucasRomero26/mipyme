import csv
from collections import Counter
from collections.abc import Iterable
from dataclasses import dataclass
from functools import cache
from importlib.resources import files


@dataclass(frozen=True)
class CategoryNames:
    """Names by UNSPSC code at every level (2-digit sector, 4-digit family, 6-digit class) and synonyms by class."""

    es: dict[str, str]
    en: dict[str, str]
    synonyms: dict[str, tuple[str, ...]]


@dataclass(frozen=True)
class Category:
    code: str
    es: str
    en: str
    synonyms: tuple[str, ...]
    open_count: int


@dataclass(frozen=True)
class Catalogue:
    categories: list[Category]
    untranslated: list[str]
    named_by_parent: list[str]
    unnamed: list[str]


def _read(name: str) -> list[dict]:
    with (files("mipyme_etl") / "data" / name).open(encoding="utf-8") as file:
        return list(csv.DictReader(file))


@cache
def reference_names() -> CategoryNames:
    """Spanish names from SECOP I, our reviewed English translation (ADR 0005) and hand-written synonyms."""
    synonyms = {
        row["code"]: tuple(word.strip() for word in f"{row['es']};{row['en']}".split(";") if word.strip())
        for row in _read("synonyms.csv")
    }
    return CategoryNames(
        es={row["code"]: row["name"] for row in _read("unspsc_es.csv")},
        en={row["code"]: row["name"] for row in _read("unspsc_en.csv")},
        synonyms=synonyms,
    )


def catalogue(open_classes: Iterable[str], names: CategoryNames, planned_classes: Iterable[str] = ()) -> Catalogue:
    """One category per class in use, counting its open processes. A class SECOP I never named takes its family's name,
    or its sector's."""
    counts = Counter(open_classes)
    categories, untranslated, named_by_parent, unnamed = [], [], [], []
    for code in sorted(set(counts) | set(planned_classes)):
        level = next((prefix for prefix in (code, code[:4], code[:2]) if prefix in names.es), None)
        if level is None:
            unnamed.append(code)
            continue
        es = names.es[level]
        if level != code:
            named_by_parent.append(code)
        if level not in names.en:
            untranslated.append(code)
        categories.append(Category(code, es, names.en.get(level, es), names.synonyms.get(code, ()), counts[code]))
    return Catalogue(categories, untranslated, named_by_parent, unnamed)
