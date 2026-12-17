# PROTOTYPE (spike branch, never merged). Fallback write path: the signed Data API as service_role.
import json
import urllib.error
import urllib.request

import boto3
from botocore.auth import SigV4Auth
from botocore.awsrequest import AWSRequest

from spike_etl import cloud


def signed_request(method: str, path: str, body: object | None = None, prefer: str | None = None) -> tuple[int, str]:
    backend_url = cloud._branch()["Backend"]["Url"]
    data = json.dumps(body).encode() if body is not None else None
    headers = {"Content-Type": "application/json"}
    if prefer:
        headers["Prefer"] = prefer
    request = AWSRequest(method=method, url=f"{backend_url}{path}", data=data, headers=headers)
    session = boto3.Session()
    credentials = session.get_credentials().get_frozen_credentials()
    SigV4Auth(credentials, "amplifygen3", session.region_name).add_auth(request)
    prepared = urllib.request.Request(request.url, data=data, headers=dict(request.headers), method=method)
    try:
        with urllib.request.urlopen(prepared, timeout=60) as response:
            return response.status, response.read().decode()
    except urllib.error.HTTPError as error:
        return error.code, error.read().decode()


def smoke_test() -> dict:
    row = {"id": "SPIKE-DATAAPI-1", "entity": "Data API smoke test", "method": "minima_cuantia"}
    inserted = signed_request("POST", "/rest/spike_processes", [row], prefer="return=representation")
    deleted = signed_request("DELETE", "/rest/spike_processes?id=eq.SPIKE-DATAAPI-1", prefer="return=representation")
    return {"insert": inserted, "delete": deleted}
