import re
from pathlib import Path

from mipyme_etl.places import DEPARTMENTS
from mipyme_etl.towns import DEPARTMENTS_BY_CODE

WEB_DEPARTMENTS = Path(__file__).parents[2] / "web" / "src" / "lib" / "departments.ts"


def test_names_departments_exactly_as_the_web_region_filter():
    web = re.findall(r'^\s*"([^"]+)",$', WEB_DEPARTMENTS.read_text(encoding="utf-8"), re.MULTILINE)
    assert web == DEPARTMENTS


def test_names_divipola_departments_as_the_app_does():
    assert sorted(DEPARTMENTS_BY_CODE.values()) == sorted(DEPARTMENTS)
