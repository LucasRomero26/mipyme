import time
from datetime import UTC, datetime

from mipyme_etl import amplify, download, load
from mipyme_etl.citizen import ALL_SECTORS
from mipyme_etl.daily import build_daily
from mipyme_etl.weekly import build_weekly

# Cache tags and paths the web app serves from the daily tables; keep in step with the web app's data module.
DAILY_TAG = "daily"
DAILY_PATHS = ["/", "/en", "/api/landing", "/api/open-processes", "/api/categories"]
PLANNED_PURCHASES_PATH = "/api/planned-purchases/{sector}"
WEEKLY_TAG = "weekly"
# The landing shows the national single-bidder share and the example card's figures.
WEEKLY_PATHS = ["/api/entity-indicators", "/", "/en"]
SECTOR_INDICATORS_PATH = "/api/sector-indicators/{sector}"
CITIZEN_PATH = "/api/citizen/{slice}"


def daily(target: amplify.Target) -> dict:
    started = time.monotonic()
    now = datetime.now(UTC)
    rows = download.open_process_rows(now)
    # Divipola only names the towns, so open processes still load without it; the map then misses their towns.
    try:
        town_rows, towns_error = download.town_rows(), None
    except (OSError, ValueError) as error:
        town_rows, towns_error = [], repr(error)
    plan_rows = download.plan_rows(now)
    conninfo = amplify.relay_conninfo(target)
    tables = build_daily(
        rows,
        now,
        town_rows=town_rows,
        plan_rows=plan_rows,
        plan_header_rows=download.plan_header_rows(now),
        national_entities=load.national_entities(conninfo),
    )
    load.replace_daily(conninfo, tables, now)
    sectors = sorted({sector for p in tables.planned_purchases for sector in p.sectors})
    sector_paths = [PLANNED_PURCHASES_PATH.format(sector=sector) for sector in sectors]
    cache = amplify.revalidate(target, [DAILY_TAG], DAILY_PATHS + sector_paths)
    usage = amplify.usage_check(target)
    return {
        "rows_downloaded": len(rows),
        "open_processes": tables.landing.open_count,
        "plan_rows_downloaded": len(plan_rows),
        "planned_purchases": len(tables.planned_purchases),
        "planned_without_a_place": sum(1 for p in tables.planned_purchases if not p.entity.department),
        "categories": len(tables.catalogue.categories),
        # Classes shown in Spanish on the English site, named after their family or sector, or left out for having no
        # name: regenerate or extend the reference data files.
        "untranslated_categories": tables.catalogue.untranslated,
        "categories_named_by_parent": tables.catalogue.named_by_parent,
        "unnamed_categories": tables.catalogue.unnamed,
        # Shown in the list but not on the map: add a spelling rule or check the department SECOP gives.
        "unplaced_towns": tables.unplaced_towns,
        "towns_error": towns_error,
        "newest_publication": tables.newest_publication.isoformat() if tables.newest_publication else None,
        "cache": cache,
        "usage": usage,
        "seconds": round(time.monotonic() - started, 1),
    }


def weekly(target: amplify.Target) -> dict:
    """The historical indicators. Between weekly runs their tables and cached file stay as this run left them."""
    started = time.monotonic()
    rows = download.awarded_rows()
    contracts = download.contract_rows()
    tables = build_weekly(rows, download.town_rows(), contracts)
    load.replace_weekly(amplify.relay_conninfo(target), tables, datetime.now(UTC))
    sectors = sorted(
        {c.code[:2] for c in tables.categories}
        | {p.code[:2] for p in tables.prices}
        | {w.family[:2] for w in tables.winners}
    )
    sector_paths = [SECTOR_INDICATORS_PATH.format(sector=sector) for sector in sectors]
    citizen_paths = [CITIZEN_PATH.format(slice=s) for s in [ALL_SECTORS, *(s.code for s in tables.citizen_sectors)]]
    cache = amplify.revalidate(target, [WEEKLY_TAG], WEEKLY_PATHS + sector_paths + citizen_paths)
    return {
        "rows_downloaded": len(rows),
        "contracts_downloaded": len(contracts),
        "entities": len(tables.entities),
        "categories": len(tables.categories),
        "reference_prices": len(tables.prices),
        "frequent_winners": len(tables.winners),
        "towns": len(tables.towns),
        "citizen_counts": len(tables.citizen),
        "processes_without_a_town": tables.processes_without_a_town,
        "unplaced_towns": tables.unplaced_towns,
        "cache": cache,
        "usage": amplify.usage_check(target),
        "seconds": round(time.monotonic() - started, 1),
    }
