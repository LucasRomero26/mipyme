import math
from dataclasses import dataclass
from datetime import UTC, datetime
from typing import Literal

from mipyme_etl.open_processes import OpenProcess

Lang = Literal["es", "en"]

# The search's amount ranges, in pesos; keep in step with AMOUNTS in web/src/lib/results.ts.
AMOUNTS = {
    "": (0, math.inf),
    "s": (0, 100_000_000),
    "m": (100_000_000, 500_000_000),
    "l": (500_000_000, math.inf),
}


@dataclass(frozen=True)
class Profile:
    """A search profile with alerts on, and the email of its account."""

    account: str
    email: str
    category: str
    region: str
    amount: str
    low_only: bool
    lang: Lang


@dataclass(frozen=True)
class Alert:
    profile: Profile
    # Every new match, newest first.
    processes: list[OpenProcess]


@dataclass(frozen=True)
class Email:
    subject: str
    text: str
    html: str
    # Where the email client's own unsubscribe button posts to.
    unsubscribe_url: str


def new_processes(processes: list[OpenProcess], previous: set[str]) -> list[OpenProcess]:
    """The open processes the previous load did not have, whatever their publication date.

    With no previous load everything would be new, so nothing is.
    """
    return [p for p in processes if p.id not in previous] if previous else []


def build_alerts(new: list[OpenProcess], profiles: list[Profile], levels: dict[str, str]) -> list[Alert]:
    """One alert per profile that a new open process matches: the seam the matching rules are tested at.

    levels holds the competition level of each entity by its code; entities with no record are missing.
    """
    newest_first = sorted(new, key=_published, reverse=True)
    found = (Alert(profile, [p for p in newest_first if _matches(p, profile, levels)]) for profile in profiles)
    return [alert for alert in found if alert.processes]


def _published(process: OpenProcess) -> datetime:
    return process.published_at or datetime.min.replace(tzinfo=UTC)


def _matches(process: OpenProcess, profile: Profile, levels: dict[str, str]) -> bool:
    """The search's own rules (matchResults in web/src/lib/results.ts), so an alert never lists what it would hide."""
    entity = process.entity
    if not process.category or process.category[:6] != profile.category:
        return False
    if profile.region and not entity.national and entity.department != profile.region:
        return False
    if profile.amount:
        low, high = AMOUNTS[profile.amount]
        if process.base_price is None or not low <= process.base_price < high:
            return False
    return not profile.low_only or levels.get(entity.code) == "low"
