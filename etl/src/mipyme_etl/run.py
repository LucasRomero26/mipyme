import time
from datetime import UTC, datetime

from mipyme_etl import amplify, download, load
from mipyme_etl.daily import build_daily

# Cache tags and paths the web app serves from the daily tables; keep in step with the web app's data module.
DAILY_TAG = "daily"
DAILY_PATHS = ["/", "/en", "/api/landing", "/api/open-processes", "/api/categories"]


def daily(target: amplify.Target) -> dict:
    started = time.monotonic()
    now = datetime.now(UTC)
    rows = download.open_process_rows(now)
    tables = build_daily(rows, now)
    load.replace_daily(amplify.relay_conninfo(target), tables, now)
    cache = amplify.revalidate(target, [DAILY_TAG], DAILY_PATHS)
    usage = amplify.usage_check(target)
    return {
        "rows_downloaded": len(rows),
        "open_processes": tables.landing.open_count,
        "categories": len(tables.catalogue.categories),
        # Classes shown in Spanish on the English site, named after their family or sector, or left out for having no
        # name: regenerate or extend the reference data files.
        "untranslated_categories": tables.catalogue.untranslated,
        "categories_named_by_parent": tables.catalogue.named_by_parent,
        "unnamed_categories": tables.catalogue.unnamed,
        "newest_publication": tables.newest_publication.isoformat() if tables.newest_publication else None,
        "cache": cache,
        "usage": usage,
        "seconds": round(time.monotonic() - started, 1),
    }
