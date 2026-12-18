"""Regenerates web/src/components/map/departments.json: simplified outlines of Colombia's departments.

The outlines come from Natural Earth's 1:10m states and provinces (public domain). Download
ne_10m_admin_1_states_provinces.zip from naturalearthdata.com and run, from etl/:

    uv run --with pyshp --with shapely python scripts/build_department_shapes.py <path to the zip>

Each outline is an SVG path in degrees with y = -latitude, the coordinate system of the results map.
"""

import json
import sys
from pathlib import Path

import shapefile
from shapely import coverage_simplify
from shapely.geometry import MultiPolygon, Polygon, shape

OUTPUT = Path(__file__).parents[2] / "web" / "src" / "components" / "map" / "departments.json"
# Degrees; about 1 km, below what the map shows at its closest zoom.
TOLERANCE = 0.01
DECIMALS = 3
# The file's names are badly encoded, so departments are named by ISO 3166-2 code. Malpelo, an uninhabited island
# with no town, is left out.
NAMES = {
    "CO-AMA": "Amazonas",
    "CO-ANT": "Antioquia",
    "CO-ARA": "Arauca",
    "CO-ATL": "Atlántico",
    "CO-BOL": "Bolívar",
    "CO-BOY": "Boyacá",
    "CO-CAL": "Caldas",
    "CO-CAQ": "Caquetá",
    "CO-CAS": "Casanare",
    "CO-CAU": "Cauca",
    "CO-CES": "Cesar",
    "CO-CHO": "Chocó",
    "CO-COR": "Córdoba",
    "CO-CUN": "Cundinamarca",
    "CO-GUA": "Guainía",
    "CO-GUV": "Guaviare",
    "CO-HUI": "Huila",
    "CO-LAG": "La Guajira",
    "CO-MAG": "Magdalena",
    "CO-MET": "Meta",
    "CO-NAR": "Nariño",
    "CO-NSA": "Norte de Santander",
    "CO-PUT": "Putumayo",
    "CO-QUI": "Quindío",
    "CO-RIS": "Risaralda",
    "CO-SAP": "San Andrés, Providencia y Santa Catalina",
    "CO-SAN": "Santander",
    "CO-SUC": "Sucre",
    "CO-TOL": "Tolima",
    "CO-VAC": "Valle del Cauca",
    "CO-VAU": "Vaupés",
    "CO-VID": "Vichada",
}
# Bogotá shares Cundinamarca's code in the file.
CAPITAL = "Bogotá D.C."


def main(source: str) -> None:
    names, outlines = [], []
    for item in shapefile.Reader(source).iterShapeRecords():
        record = item.record.as_dict()
        if record["adm0_a3"] != "COL" or record["iso_3166_2"] not in NAMES:
            continue
        capital = record["type_en"] == "Federal District"
        names.append(CAPITAL if capital else NAMES[record["iso_3166_2"]])
        outlines.append(shape(item.shape.__geo_interface__))
    # Simplifying the departments together keeps shared borders shared, so no gaps open between neighbours.
    simplified = coverage_simplify(outlines, TOLERANCE)
    departments = sorted(
        ({"name": n, "d": _path(g)} for n, g in zip(names, simplified, strict=True)), key=lambda d: d["name"]
    )
    OUTPUT.parent.mkdir(parents=True, exist_ok=True)
    OUTPUT.write_text(json.dumps(departments, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print(f"{len(departments)} departments, {OUTPUT.stat().st_size:,} bytes")


def _path(geometry: Polygon | MultiPolygon) -> str:
    polygons = geometry.geoms if isinstance(geometry, MultiPolygon) else [geometry]
    return "".join(_ring(ring) for polygon in polygons for ring in [polygon.exterior, *polygon.interiors])


def _ring(ring) -> str:
    points = [f"{round(x, DECIMALS):g} {round(-y, DECIMALS):g}" for x, y in ring.coords[:-1]]
    return "M" + "L".join(points) + "Z" if len(points) > 2 else ""


if __name__ == "__main__":
    main(sys.argv[1])
