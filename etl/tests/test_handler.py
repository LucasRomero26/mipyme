import pytest

from mipyme_etl import amplify, handler, run


@pytest.fixture
def target_env(monkeypatch):
    monkeypatch.setenv("AMPLIFY_APP", "mipyme")
    monkeypatch.setenv("AMPLIFY_ENV", "production")
    monkeypatch.setenv("AMPLIFY_BRANCH", "production")


def test_a_failed_load_still_checks_the_plan_usage_and_then_fails(monkeypatch, target_env):
    checked = []

    def broken_load(target):
        raise ConnectionError("datos.gov.co is down")

    monkeypatch.setattr(run, "daily", broken_load)
    monkeypatch.setattr(amplify, "usage_check", lambda target: checked.append(target) or {"alert": False})

    with pytest.raises(ConnectionError):
        handler.handler({"load": "daily"}, None)
    assert checked == [amplify.Target("mipyme", "production", "production")]


def test_a_failing_usage_check_does_not_hide_the_load_error(monkeypatch, target_env):
    def broken_load(target):
        raise ConnectionError("datos.gov.co is down")

    def broken_check(target):
        raise RuntimeError("no usage figures")

    monkeypatch.setattr(run, "weekly", broken_load)
    monkeypatch.setattr(amplify, "usage_check", broken_check)

    with pytest.raises(ConnectionError):
        handler.handler({"load": "weekly"}, None)


def test_a_load_returns_its_result(monkeypatch, target_env):
    monkeypatch.setattr(run, "weekly", lambda target: {"entities": 3})
    assert handler.handler({"load": "weekly"}, None) == {"entities": 3}
