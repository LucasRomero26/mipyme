import json

from mipyme_etl import amplify, run


def main() -> None:
    target = amplify.Target.from_args("Run the daily load against a deployed Amplify branch.")
    print(json.dumps(run.daily(target), indent=2))


if __name__ == "__main__":
    main()
