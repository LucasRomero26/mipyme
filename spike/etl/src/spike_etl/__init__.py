# PROTOTYPE (spike branch, never merged).
import json
import os
import sys
import time
from datetime import date, timedelta

from spike_etl import acceptance, cloud, counts, dataapi, history, load, processes


def handler(event: dict, context: object = None) -> dict:
    started = time.monotonic()
    job = event["job"]
    if job == "sample":
        target = event.get("target", "local")
        result = run_sample(conninfo_for(target), target)
    elif job == "counts":
        result = counts.scope_counts()
    elif job == "usage":
        result = cloud.usage()
    elif job == "dataapi-smoke":
        result = dataapi.smoke_test()
    elif job == "acceptance":
        result = acceptance.run()
    elif job == "history":
        result = history.one_year_by_entity(date.today())
    else:
        raise ValueError(f"Unknown job: {job}")
    result["elapsed_seconds"] = round(time.monotonic() - started, 1)
    print(json.dumps({"job": job, **result}, ensure_ascii=False))
    return result


def conninfo_for(target: str) -> str:
    if target == "cloud":
        return cloud.relay_conninfo()
    return os.environ["SPIKE_DB_URL"]


def run_sample(conninfo: str, target: str) -> dict:
    today = date.today()
    days, counts_by_method = processes.choose_sample_window(today)
    download_started = time.monotonic()
    records = processes.download_sample(today - timedelta(days=days))
    download_seconds = round(time.monotonic() - download_started, 1)
    load.replace_processes(conninfo, records)
    revalidated = cloud.revalidate_cache() if target == "cloud" else None
    return {
        "revalidation": revalidated,
        "window_days": days,
        "counts_by_method": counts_by_method,
        "records_loaded": len(records),
        "download_seconds": download_seconds,
        "sizes": load.table_sizes(conninfo),
        "usage": cloud.usage_check() if target == "cloud" else None,
    }


def main() -> None:
    handler(json.loads(sys.argv[1]) if len(sys.argv) > 1 else {"job": "sample"})
