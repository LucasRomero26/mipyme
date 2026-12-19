import argparse
import os
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass

import boto3
import certifi
from psycopg.conninfo import make_conninfo

# Amplify Basic plan allowances: 1 GiB of storage per branch and 100 BCU-hours per backend each month.
STORAGE_ALLOWANCE_BYTES = 1024**3
BCU_HOURS_ALLOWANCE = 100
ALERT_SHARE = 0.6


@dataclass(frozen=True)
class Target:
    app: str
    environment: str
    branch: str

    @classmethod
    def from_env(cls) -> "Target":
        return cls(os.environ["AMPLIFY_APP"], os.environ["AMPLIFY_ENV"], os.environ["AMPLIFY_BRANCH"])

    @classmethod
    def from_args(cls, description: str) -> "Target":
        parser = argparse.ArgumentParser(description=description)
        parser.add_argument("--app", default="mipyme")
        parser.add_argument("--env", default="preview")
        parser.add_argument("--branch", required=True, help="the backend branch, e.g. mvp for git deploys of mvp")
        args = parser.parse_args()
        return cls(args.app, args.env, args.branch)


def _get_branch(target: Target) -> dict:
    return boto3.client("amplifygen3").get_branch(
        AppName=target.app, EnvironmentName=target.environment, BranchName=target.branch
    )


def relay_conninfo(target: Target) -> str:
    connection = _get_branch(target)["Backend"]["DatabaseConnection"]
    # The token is the password: it stays in memory and is never printed or logged.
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
        # A CA file rather than "system": the libpq bundled with psycopg-binary may not find the OS trust store.
        sslrootcert=certifi.where(),
    )


def _alias(target: Target) -> dict:
    return boto3.client("amplifygen3").get_alias(
        AppName=target.app, EnvironmentName=target.environment, AliasName=target.environment
    )


def site_url(target: Target) -> str:
    return _alias(target)["Url"].rstrip("/")


def revalidate(target: Target, tags: list[str], paths: list[str]) -> dict:
    """Revalidates the tagged cache of every deployment taking traffic, then visits the paths to rebuild them."""
    client = boto3.client("amplifygen3")
    alias = _alias(target)
    deployment_ids = [route["DeploymentId"] for route in alias["RoutingConfig"]]
    revalidated_at = time.time()
    for deployment_id in deployment_ids:
        client.start_cache_revalidation(
            AppName=target.app, EnvironmentName=target.environment, DeploymentId=deployment_id, CacheTags=tags
        )
    return {"deployments": deployment_ids, "warm_seconds": _warm(alias["Url"], paths, revalidated_at)}


# Each sector's planned purchases is its own path, so dozens are warmed after every daily load.
WARM_WORKERS = 4


def _warm(site: str, paths: list[str], revalidated_at: float, seconds_per_path: int = 120) -> dict:
    # The first visit after a revalidation gets the old copy and rebuilds it in the background, which wakes the
    # database. Visiting here moves that wake into the load, while the database is already awake (ADR 0001).
    # A copy younger than the revalidation (its Age header) proves the path was rebuilt. A failed visit does not
    # fail the run: the load is already committed.
    def visit(path: str) -> float | str:
        give_up_at = time.time() + seconds_per_path
        try:
            while True:
                request = urllib.request.Request(site.rstrip("/") + path, headers={"Accept-Encoding": "gzip"})
                with urllib.request.urlopen(request, timeout=60) as response:
                    response.read()
                    age = int(response.headers.get("Age") or 0)
                elapsed = time.time() - revalidated_at
                if age < elapsed - 1:
                    return round(elapsed, 1)
                if time.time() > give_up_at:
                    return "not rebuilt in time"
                time.sleep(5)
        except OSError as error:
            return f"failed: {error}"

    with ThreadPoolExecutor(max_workers=WARM_WORKERS) as pool:
        return dict(zip(paths, pool.map(visit, paths), strict=True))


def database_usage(target: Target) -> dict:
    return _get_branch(target)["Backend"]["DatabaseUsage"]


def usage_check(target: Target) -> dict:
    usage = database_usage(target)
    shares = {
        "storage_share": (usage.get("StorageBytes") or 0) / STORAGE_ALLOWANCE_BYTES,
        "bcu_hours_share": (usage.get("MonthlyBackendCapacityUnitHours") or 0) / BCU_HOURS_ALLOWANCE,
    }
    over = [name for name, share in shares.items() if share >= ALERT_SHARE]
    if over:
        print(f"USAGE ALERT: {', '.join(over)} at or above {ALERT_SHARE:.0%} of the Basic plan allowance: {shares}")
    return {name: round(share, 4) for name, share in shares.items()} | {"alert": bool(over)}
