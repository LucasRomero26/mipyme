import csv
from pathlib import Path

from rows import NOW, process

from mipyme_etl.catalogue import CategoryNames, reference_names
from mipyme_etl.daily import build_daily

DATA = Path(__file__).parents[1] / "src" / "mipyme_etl" / "data"

NAMES = CategoryNames(
    es={
        "47": "Equipos y Suministros para Limpieza",
        "4713": "Suministros de aseo y limpieza",
        "471317": "Suministros para aseos",
        "471318": "Soluciones de limpieza y desinfección",
        "4410": "Maquinaria, suministros y accesorios de oficina",
        "441216": "Suministros de escritorio",
    },
    en={
        "47": "Cleaning equipment and supplies",
        "4713": "Cleaning and janitorial supplies",
        "471317": "Restroom supplies",
        "4410": "Office machines, supplies and accessories",
    },
    synonyms={"471317": ("papel higiénico", "toilet paper")},
)


def catalogue(*categories: str | None):
    rows = [
        process(id_del_proceso=f"CO1.REQ.{i}", codigo_principal_de_categoria=code) for i, code in enumerate(categories)
    ]
    return build_daily(rows, NOW, NAMES).catalogue


def test_lists_each_class_of_the_open_processes_once_with_its_open_count():
    result = catalogue("V1.47131700", "V1.47131701", "V1.47131802")
    assert [(c.code, c.open_count) for c in result.categories] == [("471317", 2), ("471318", 1)]


def test_names_a_class_in_spanish_and_english_with_its_synonyms():
    [category] = catalogue("V1.47131700").categories
    assert (category.es, category.en, category.synonyms) == (
        "Suministros para aseos",
        "Restroom supplies",
        ("papel higiénico", "toilet paper"),
    )


def test_falls_back_to_the_spanish_name_and_reports_classes_without_an_english_one():
    result = catalogue("V1.47131802")
    assert [(c.es, c.en) for c in result.categories] == [("Soluciones de limpieza y desinfección",) * 2]
    assert result.untranslated == ["471318"]


def test_names_a_class_missing_from_the_names_after_its_family():
    result = catalogue("V1.47139900", "V1.44109900")
    assert [(c.code, c.es, c.en) for c in result.categories] == [
        ("441099", "Maquinaria, suministros y accesorios de oficina", "Office machines, supplies and accessories"),
        ("471399", "Suministros de aseo y limpieza", "Cleaning and janitorial supplies"),
    ]
    assert result.named_by_parent == ["441099", "471399"]


def test_leaves_out_and_reports_classes_without_a_name_at_any_level():
    result = catalogue("V1.99999900", None)
    assert result.categories == []
    assert result.unnamed == ["999999"]


def read(name: str) -> list[dict]:
    with (DATA / name).open(encoding="utf-8") as file:
        return list(csv.DictReader(file))


def test_every_english_name_translates_a_spanish_one():
    spanish = {row["code"] for row in read("unspsc_es.csv")}
    assert [row["code"] for row in read("unspsc_en.csv") if row["code"] not in spanish] == []


def test_every_synonym_belongs_to_a_named_class_and_has_words_in_both_languages():
    names = reference_names()
    rows = read("synonyms.csv")
    assert [r["code"] for r in rows if r["code"] not in names.en or not r["es"].strip() or not r["en"].strip()] == []
    assert len({r["code"] for r in rows}) == len(rows)
