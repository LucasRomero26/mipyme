from contextlib import nullcontext

import pytest
from rows import NOW, process

from mipyme_etl import amplify, download, handler, load, run
from mipyme_etl.alerts import Profile
from mipyme_etl.daily import build_daily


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


TARGET = amplify.Target("mipyme", "production", "production")


class FakeDatabase:
    """The profiles and levels the alerts read, and the accounts they record."""

    def __init__(self, monkeypatch, profiles):
        self.recorded = []
        monkeypatch.setenv("UNSUBSCRIBE_SECRET", "0123456789abcdef0123456789abcdef")
        monkeypatch.setattr(amplify, "relay_conninfo", lambda target: "")
        monkeypatch.setattr(amplify, "site_url", lambda target: "https://mipymes.example")
        monkeypatch.setattr(run.psycopg, "connect", lambda *args, **kwargs: nullcontext())
        monkeypatch.setattr(load, "alert_profiles", lambda conn: profiles)
        monkeypatch.setattr(load, "entity_levels", lambda conn: {})
        monkeypatch.setattr(load, "record_alert", lambda conn, account: self.recorded.append(account))


def alert_profile(account: str) -> Profile:
    return Profile(account, f"{account}@empresa.example", "471317", "", "", False, "es")


def test_the_alerts_reach_every_profile_but_the_one_whose_email_fails(monkeypatch):
    database = FakeDatabase(monkeypatch, [alert_profile("a1"), alert_profile("a2")])
    sent = []

    def send(to, email):
        if to.startswith("a1"):
            raise ConnectionError("rejected")
        sent.append((to, email.subject))

    monkeypatch.setattr(run, "send", send)
    result = run.send_alerts(TARGET, build_daily([process()], NOW), {"an older process"}, NOW)
    assert result == {"new_processes": 1, "matched": 2, "sent": 1, "failed": 1}
    assert [to for to, _ in sent] == ["a2@empresa.example"]
    assert database.recorded == ["a2"]


def test_alerts_that_cannot_run_are_reported_without_failing_the_load(monkeypatch):
    def unreachable(target):
        raise ConnectionError("no relay")

    monkeypatch.setenv("UNSUBSCRIBE_SECRET", "0123456789abcdef0123456789abcdef")
    monkeypatch.setattr(amplify, "relay_conninfo", unreachable)
    result = run.send_alerts(TARGET, build_daily([process()], NOW), {"an older process"}, NOW)
    assert result == {
        "new_processes": 1,
        "matched": 0,
        "sent": 0,
        "failed": 0,
        "error": "ConnectionError('no relay')",
    }


def test_no_alert_goes_out_without_the_secret_that_lets_it_be_stopped(monkeypatch):
    FakeDatabase(monkeypatch, [alert_profile("a1")])
    monkeypatch.delenv("UNSUBSCRIBE_SECRET")
    sent = []
    monkeypatch.setattr(run, "send", lambda to, email: sent.append(to))
    result = run.send_alerts(TARGET, build_daily([process()], NOW), {"an older process"}, NOW)
    assert result["error"] == "KeyError('UNSUBSCRIBE_SECRET')"
    assert sent == []


def test_a_load_with_nothing_new_does_not_wake_the_database_again(monkeypatch):
    def unexpected(target):
        raise AssertionError("connected")

    monkeypatch.setattr(amplify, "relay_conninfo", unexpected)
    result = run.send_alerts(TARGET, build_daily([process()], NOW), {"CO1.REQ.1"}, NOW)
    assert result == {"new_processes": 0, "matched": 0, "sent": 0, "failed": 0}


def test_the_alerts_go_out_even_if_the_cache_cannot_be_refreshed(monkeypatch):
    def broken_cache(*args):
        raise ConnectionError("no cache")

    alerted = []
    FakeDatabase(monkeypatch, [])
    monkeypatch.setattr(download, "open_process_rows", lambda now: [])
    monkeypatch.setattr(download, "town_rows", lambda: [])
    monkeypatch.setattr(download, "plan_rows", lambda now: [])
    monkeypatch.setattr(download, "plan_header_rows", lambda now: [])
    monkeypatch.setattr(load, "national_entities", lambda conninfo: set())
    monkeypatch.setattr(load, "replace_daily", lambda *args: {"an older process"})
    monkeypatch.setattr(amplify, "revalidate", broken_cache)
    monkeypatch.setattr(run, "send_alerts", lambda target, tables, previous, now: alerted.append(previous) or {})

    with pytest.raises(ConnectionError, match="no cache"):
        run.daily(TARGET)
    assert alerted == [{"an older process"}]
