import json

from mipyme_etl import amplify, run


def handler(event: dict, context: object) -> dict:
    """{"load": "weekly"} recomputes the historical indicators; any other event runs the daily load."""
    target = amplify.Target.from_env()
    result = run.weekly(target) if event.get("load") == "weekly" else run.daily(target)
    print(json.dumps(result))
    return result
