# PROTOTYPE (spike branch, never merged). Seam A: checks from outside that public traffic never
# wakes the database, reading Amplify's own usage figures before and after.
import json
import os
import time
import urllib.request
from collections import Counter
from datetime import datetime, timezone

from spike_etl import cloud

SITE = "https://preview-lxkw--mipyme-spike.amplify.app"
PATHS = ["/", "/api/processes"]
SAMPLING_SECONDS = 300


def log(step: str, **values: object) -> None:
    print(json.dumps({"at": datetime.now(timezone.utc).isoformat(timespec="seconds"), "step": step, **values}), flush=True)


def visit(path: str) -> tuple[str, str | None]:
    request = urllib.request.Request(SITE + path, headers={"Accept-Encoding": "gzip"})
    with urllib.request.urlopen(request, timeout=60) as response:
        response.read()
        return response.headers.get("X-Amplify-Cache", "none"), response.headers.get("Age")


def burst(total: int) -> dict:
    caches: Counter[str] = Counter()
    for i in range(total):
        cache, _ = visit(PATHS[i % len(PATHS)])
        caches[cache] += 1
    return dict(caches)


def wait_until_asleep() -> dict:
    while True:
        reading = cloud.usage()
        if reading["sampled_at"]:
            idle = (datetime.now(timezone.utc) - datetime.fromisoformat(reading["sampled_at"])).total_seconds()
            if idle > 2 * SAMPLING_SECONDS:
                return reading
        time.sleep(60)


def run() -> dict:
    if os.environ.get("AWS_LAMBDA_FUNCTION_NAME"):
        raise RuntimeError("The acceptance job sleeps over 20 minutes: run it from a machine, not Lambda.")
    asleep = wait_until_asleep()
    log("asleep", usage=asleep)
    caches = burst(200)
    log("burst_200", caches=caches)
    time.sleep(2 * SAMPLING_SECONDS + 60)
    after_burst = cloud.usage()
    log("after_burst", usage=after_burst)

    log("revalidated", revalidation=cloud.revalidate_cache())
    time.sleep(20)
    first = [visit("/api/processes") for _ in range(3)]
    rest = burst(47)
    log("after_invalidation", first_visits=first, rest=rest)
    time.sleep(2 * SAMPLING_SECONDS + 60)
    after_invalidation = cloud.usage()
    log("after_invalidation_usage", usage=after_invalidation)

    return {
        "burst_left_last_used_unchanged": after_burst["last_used_at"] == asleep["last_used_at"],
        "burst_left_bcu_unchanged": after_burst["bcu_hours_this_month"] == asleep["bcu_hours_this_month"],
        "invalidation_woke_database": after_invalidation["last_used_at"] != after_burst["last_used_at"],
        "bcu_hours_added_by_one_wake": (after_invalidation["bcu_hours_this_month"] or 0)
        - (after_burst["bcu_hours_this_month"] or 0),
    }
