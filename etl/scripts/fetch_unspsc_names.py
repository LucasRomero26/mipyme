"""Regenerates src/mipyme_etl/data/unspsc_es.csv: Spanish names of UNSPSC sectors, families and classes.

SECOP II carries codes without names, so the names come from SECOP I, whose processes name the sector, family and
class of each code. Grouping a whole SECOP I dataset times out, so it is grouped one upload year at a time (a few
minutes in all). Run it by hand when new classes appear: uv run python scripts/fetch_unspsc_names.py
"""

import csv
import re
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

from mipyme_etl.socrata import query

OUTPUT = Path(__file__).parents[1] / "src" / "mipyme_etl" / "data" / "unspsc_es.csv"
SOURCES = {"qddk-cgux": range(2012, 2018), "f789-7hwg": range(2018, 2027)}
LEVELS = {
    "id_objeto_a_contratar": ("objeto_a_contratar", 2),
    "id_familia": ("nombre_familia", 4),
    "id_clase": ("nombre_clase", 6),
}


PAGE = 50000


def main() -> None:
    names: defaultdict[str, Counter[str]] = defaultdict(Counter)
    columns = ", ".join(f"{code}, {name}" for code, (name, _) in LEVELS.items())
    for dataset, years in SOURCES.items():
        for year in years:
            rows = query(
                dataset,
                select=f"{columns}, count(*) as n",
                where=f"anno_cargue_secop = {year}",
                group=columns,
                limit=str(PAGE),
            )
            assert len(rows) < PAGE, f"{dataset} {year}: the groups fill a whole page, so names may be missing"
            print(dataset, year, len(rows), "groups", flush=True)
            for row in rows:
                for code_column, (name_column, digits) in LEVELS.items():
                    code = str(row.get(code_column) or "").split(".")[0][:digits]
                    name = re.sub(r"\s+", " ", unicodedata.normalize("NFC", row.get(name_column) or "")).strip()
                    if len(code) == digits and code.isdigit() and name:
                        names[code][name] += int(row["n"])
    with OUTPUT.open("w", encoding="utf-8", newline="") as file:
        writer = csv.writer(file, lineterminator="\n")
        writer.writerow(["code", "name"])
        # A code named differently over the years keeps its most frequent name.
        writer.writerows(sorted((code, counts.most_common(1)[0][0]) for code, counts in names.items()))
    print(f"{len(names)} names written to {OUTPUT}")


if __name__ == "__main__":
    main()
