import json

from mipyme_etl import amplify, run


def handler(event: dict, context: object) -> dict:
    result = run.daily(amplify.Target.from_env())
    print(json.dumps(result))
    return result
