# PROTOTYPE (spike branch, never merged).
import os
import time
import urllib.request

import boto3
import certifi
from psycopg.conninfo import make_conninfo

APP = os.environ.get("SPIKE_APP", "mipyme-spike")
ENVIRONMENT = os.environ.get("SPIKE_ENV", "preview")
BRANCH = os.environ.get("SPIKE_BRANCH", "source-upload")
CACHE_TAG = "processes"
TAGGED_PATHS = ["/", "/api/processes"]
# Amplify Basic plan allowances: 1 GiB storage per branch, 100 BCU-hours per backend per month.
STORAGE_ALLOWANCE_BYTES = 1024**3
BCU_HOURS_ALLOWANCE = 100
ALERT_SHARE = 0.6


def _branch() -> dict:
    return boto3.client("amplifygen3").get_branch(
        AppName=APP, EnvironmentName=ENVIRONMENT, BranchName=BRANCH
    )


def relay_conninfo() -> str:
    connection = _branch()["Backend"]["DatabaseConnection"]
    # The token is the password: it lives only in memory and is never printed or logged.
    token = boto3.client("signin").create_oauth2_token_with_iam(
        grantType="client_credentials", resource="amplifygen3.amazonaws.com"
    )["accessToken"]
    return make_conninfo(
        host=connection["Host"],
        port=connection["Port"],
        user=connection["Username"],
        dbname=connection["DatabaseName"],
        password=token,
        sslmode="verify-full",
        # A CA file, not "system": the libpq bundled with psycopg-binary may not find the OS trust store.
        sslrootcert=certifi.where(),
    )


def _iso(moment: object) -> str | None:
    return moment.isoformat() if moment else None


def usage() -> dict:
    database_usage = _branch()["Backend"]["DatabaseUsage"]
    return {
        "bcu_hours_this_month": database_usage.get("MonthlyBackendCapacityUnitHours"),
        "storage_bytes": database_usage.get("StorageBytes"),
        "connections": database_usage.get("Connections"),
        "last_used_at": _iso(database_usage.get("LastUsedAt")),
        "sampled_at": _iso(database_usage.get("SampledAt")),
    }


def revalidate_cache() -> dict:
    amplify = boto3.client("amplifygen3")
    alias = amplify.get_alias(AppName=APP, EnvironmentName=ENVIRONMENT, AliasName=ENVIRONMENT)
    routing = alias["RoutingConfig"]
    # During a gradual rollout two deployments share traffic; each keeps its own cache.
    deployment_ids = [route["DeploymentId"] for route in routing]
    for deployment_id in deployment_ids:
        amplify.start_cache_revalidation(
            AppName=APP, EnvironmentName=ENVIRONMENT, DeploymentId=deployment_id, CacheTags=[CACHE_TAG]
        )
    return {"deployments": deployment_ids, "warm_seconds": warm(alias["Url"], time.time())}


def warm(site: str, revalidated_at: float, deadline_seconds: int = 120) -> dict:
    # The first visit after a revalidation gets the stale copy and regenerates it in the background,
    # waking the database. Visiting here moves that wake into the ETL run, while the database is awake.
    # A copy younger than the revalidation (Age header) proves the path was regenerated.
    # A failed visit must not fail the run: the load is already committed.
    seconds: dict[str, float | str] = {}
    for path in TAGGED_PATHS:
        try:
            while True:
                request = urllib.request.Request(site + path, headers={"Accept-Encoding": "gzip"})
                with urllib.request.urlopen(request, timeout=60) as response:
                    response.read()
                    age = int(response.headers.get("Age") or 0)
                elapsed = time.time() - revalidated_at
                if age < elapsed - 1 or elapsed > deadline_seconds:
                    seconds[path] = round(elapsed, 1)
                    break
                time.sleep(5)
        except OSError as error:
            seconds[path] = f"failed: {error}"
    return seconds


def usage_check() -> dict:
    reading = usage()
    shares = {
        "storage_share": (reading["storage_bytes"] or 0) / STORAGE_ALLOWANCE_BYTES,
        "bcu_hours_share": (reading["bcu_hours_this_month"] or 0) / BCU_HOURS_ALLOWANCE,
    }
    over = [name for name, share in shares.items() if share > ALERT_SHARE]
    if over:
        print(f"USAGE ALERT: {', '.join(over)} above {ALERT_SHARE:.0%} of the Basic plan allowance: {shares}")
    return {**reading, **{name: round(share, 4) for name, share in shares.items()}, "alert": bool(over)}
