# PROTOTYPE (spike branch, never merged). Measures how long one year of awarded processes takes to
# download and aggregate in memory; nothing is written to the database.
import statistics
from collections import defaultdict
from datetime import date, timedelta

from spike_etl.processes import COMPETITIVE_METHODS, DATASET, competitive_filter, published_since
from spike_etl.socrata import query_all

# No supplier names or IDs: suppliers can be natural persons (CLAUDE.md, personal data).
COLUMNS = [
    "id_del_proceso",
    "nit_entidad",
    "modalidad_de_contratacion",
    "codigo_principal_de_categoria",
    "proveedores_unicos_con",
    "valor_total_adjudicacion",
]


def one_year_by_entity(today: date) -> dict:
    bidders_by_entity: dict[str, list[int]] = defaultdict(list)
    seen: set[str] = set()
    rows = 0
    for row in query_all(
        DATASET,
        select=", ".join(COLUMNS),
        where=f"{published_since(today - timedelta(days=365))} AND {competitive_filter()} AND adjudicado = 'Si'",
        order="id_del_proceso",
    ):
        rows += 1
        bidders = int(float(row.get("proveedores_unicos_con") or 0))
        if row["id_del_proceso"] in seen or bidders == 0:
            continue
        seen.add(row["id_del_proceso"])
        bidders_by_entity[row.get("nit_entidad") or ""].append(bidders)
    single_bidder_share = {
        nit: sum(1 for b in bids if b == 1) / len(bids) for nit, bids in bidders_by_entity.items() if len(bids) >= 5
    }
    return {
        "rows_downloaded": rows,
        "processes": len(seen),
        "entities": len(bidders_by_entity),
        "entities_with_enough_sample": len(single_bidder_share),
        "median_single_bidder_share": (
            round(statistics.median(single_bidder_share.values()), 3) if single_bidder_share else None
        ),
        "methods": len(set(COMPETITIVE_METHODS.values())),
    }
