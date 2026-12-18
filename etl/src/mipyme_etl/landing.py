from dataclasses import dataclass
from datetime import datetime, timedelta

from mipyme_etl.open_processes import OpenProcess

# The landing's example card shows a process a small business could still bid for.
FEATURED_MIN_TIME_LEFT = timedelta(days=2)
FEATURED_PRICE_RANGE = (10_000_000, 500_000_000)


@dataclass(frozen=True)
class LandingFigures:
    open_count: int
    open_value: float
    featured: OpenProcess | None


def landing_figures(processes: list[OpenProcess], now: datetime) -> LandingFigures:
    return LandingFigures(
        open_count=len(processes),
        open_value=sum(p.base_price for p in processes if p.base_price),
        featured=_featured(processes, now),
    )


def _featured(processes: list[OpenProcess], now: datetime) -> OpenProcess | None:
    low, high = FEATURED_PRICE_RANGE
    candidates = [
        p
        for p in processes
        if p.name
        and p.entity.name
        and p.base_price
        and low <= p.base_price <= high
        and p.deadline - now >= FEATURED_MIN_TIME_LEFT
    ]
    return min(candidates, key=lambda p: (p.deadline, p.id), default=None)
