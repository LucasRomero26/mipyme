# PROTOTYPE (spike branch, never merged).
import os

import boto3
import certifi
from psycopg.conninfo import make_conninfo

APP = os.environ.get("SPIKE_APP", "mipyme-spike")
ENVIRONMENT = os.environ.get("SPIKE_ENV", "preview")
BRANCH = os.environ.get("SPIKE_BRANCH", "source-upload")
CACHE_TAG = "processes"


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


def usage() -> dict:
    database_usage = _branch()["Backend"]["DatabaseUsage"]
    return {
        "bcu_hours_this_month": database_usage.get("MonthlyBackendCapacityUnitHours"),
        "storage_bytes": database_usage.get("StorageBytes"),
        "connections": database_usage.get("Connections"),
        "last_used_at": str(database_usage.get("LastUsedAt")),
        "sampled_at": str(database_usage.get("SampledAt")),
    }


def revalidate_cache() -> str:
    amplify = boto3.client("amplifygen3")
    routing = amplify.get_alias(AppName=APP, EnvironmentName=ENVIRONMENT, AliasName=ENVIRONMENT)["RoutingConfig"]
    # During a gradual rollout two deployments share traffic; each keeps its own cache.
    deployment_ids = [route["DeploymentId"] for route in routing]
    for deployment_id in deployment_ids:
        amplify.start_cache_revalidation(
            AppName=APP, EnvironmentName=ENVIRONMENT, DeploymentId=deployment_id, CacheTags=[CACHE_TAG]
        )
    return ",".join(deployment_ids)
