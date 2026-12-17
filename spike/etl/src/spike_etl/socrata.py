# PROTOTYPE (spike branch, never merged).
import json
import os
import urllib.parse
import urllib.request
from collections.abc import Iterator

BASE_URL = "https://www.datos.gov.co/resource"


def query(dataset: str, **soql: str) -> list[dict]:
    params = urllib.parse.urlencode({f"${key}": value for key, value in soql.items()})
    request = urllib.request.Request(
        f"{BASE_URL}/{dataset}.json?{params}",
        headers={"X-App-Token": os.environ["DATOS_GOV_APP_TOKEN"]},
    )
    with urllib.request.urlopen(request, timeout=300) as response:
        return json.load(response)


def query_all(dataset: str, page_size: int = 50_000, **soql: str) -> Iterator[dict]:
    offset = 0
    while True:
        page = query(dataset, limit=str(page_size), offset=str(offset), **soql)
        yield from page
        if len(page) < page_size:
            return
        offset += page_size


def quote(value: str) -> str:
    return "'" + value.replace("'", "''") + "'"
