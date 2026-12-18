"""Checks that a burst of public visits leaves the database asleep, reading Amplify's own usage figures.

Run it from a machine after a load into preview: waiting for the database to fall asleep takes over 10 minutes.
The edge cache is kept per CloudFront location and the ETL only warms the one nearest the Lambda, so the first visit
from this machine's location may rebuild a page once and wake the database (the bounded exception in ADR 0001). The
check therefore warms its own location first and only then measures the burst.
"""

import json
import sys
import time
import urllib.request
from collections import Counter
from datetime import UTC, datetime

from mipyme_etl import amplify
from mipyme_etl.run import DAILY_PATHS

# Amplify samples the database every 5 minutes while it is awake and stops about 10 minutes after the last activity.
SAMPLING_SECONDS = 300
MAX_WAIT_SECONDS = 3600
BURST_VISITS = 200
WARM_ATTEMPTS = 5
WARM_PAUSE_SECONDS = 20


def _visit(url: str) -> tuple[str, bytes]:
    request = urllib.request.Request(url)
    with urllib.request.urlopen(request, timeout=60) as response:
        return response.headers.get("X-Amplify-Cache", "none"), response.read()


def _warm(site: str) -> dict[str, str]:
    """Visits each path until this location's edge serves it from cache; a miss rebuilds it in the background."""
    caches = {}
    for path in DAILY_PATHS:
        for _ in range(WARM_ATTEMPTS):
            caches[path] = _visit(site + path)[0]
            if caches[path] == "Hit":
                break
            time.sleep(WARM_PAUSE_SECONDS)
    return caches


def _wait_until_asleep(target: amplify.Target) -> dict:
    give_up_at = time.time() + MAX_WAIT_SECONDS
    while time.time() < give_up_at:
        usage = amplify.database_usage(target)
        sampled_at = usage.get("SampledAt")
        if sampled_at and (datetime.now(UTC) - sampled_at).total_seconds() > 2 * SAMPLING_SECONDS:
            return usage
        time.sleep(60)
    raise TimeoutError("The database did not fall asleep within an hour; something keeps waking it.")


def check(target: amplify.Target) -> dict:
    site = amplify.site_url(target)
    _, body = _visit(site + "/api/landing")
    figures = json.loads(body)
    warmed = _warm(site)
    asleep = _wait_until_asleep(target)
    caches = Counter(_visit(site + DAILY_PATHS[i % len(DAILY_PATHS)])[0] for i in range(BURST_VISITS))
    time.sleep(2 * SAMPLING_SECONDS + 60)
    after = amplify.database_usage(target)
    return {
        "site": site,
        "served_load": figures and figures.get("updatedAt"),
        "warmed": warmed,
        "caches": dict(caches),
        "last_used_unchanged": after.get("LastUsedAt") == asleep.get("LastUsedAt"),
        "bcu_hours_unchanged": after.get("MonthlyBackendCapacityUnitHours")
        == asleep.get("MonthlyBackendCapacityUnitHours"),
    }


def main() -> None:
    result = check(amplify.Target.from_args("Check that public visits leave the database asleep."))
    print(json.dumps(result, indent=2, default=str))
    passed = result["served_load"] and result["last_used_unchanged"] and result["bcu_hours_unchanged"]
    sys.exit(0 if passed else 1)


if __name__ == "__main__":
    main()
