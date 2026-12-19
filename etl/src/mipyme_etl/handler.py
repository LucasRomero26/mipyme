import json

from mipyme_etl import amplify, run


def handler(event: dict, context: object) -> dict:
    """{"load": "weekly"} recomputes the historical indicators; any other event runs the daily load."""
    target = amplify.Target.from_env()
    try:
        result = run.weekly(target) if event.get("load") == "weekly" else run.daily(target)
    except Exception:
        # Visitors keep using the allowance while loads fail, so a failed load still checks it; the load's error wins.
        try:
            amplify.usage_check(target)
        except Exception as error:
            print(f"Usage check after a failed load also failed: {error!r}")
        raise
    print(json.dumps(result))
    return result
