# PROTOTYPE (spike branch, never merged).
from datetime import datetime, timedelta, timezone

from spike_etl import processes
from spike_etl.socrata import query

PAA_DATASET = "9sue-ezhx"


def scope_counts() -> dict[str, int]:
    now_bogota = datetime.now(timezone(timedelta(hours=-5))).strftime("%Y-%m-%dT%H:%M:%S")
    competitive = processes.competitive_filter()
    awarded_2024_2026 = (
        f"{competitive} AND adjudicado = 'Si' AND fecha_de_publicacion_del >= '2024-01-01T00:00:00'"
    )

    def one(dataset: str, select: str, where: str) -> dict:
        return query(dataset, select=select, where=where)[0]

    open_now = one(
        processes.DATASET,
        "count(distinct id_del_proceso) as n",
        f"{competitive} AND fecha_de_recepcion_de > '{now_bogota}'",
    )
    awarded = one(
        processes.DATASET,
        "count(distinct id_del_proceso) as processes, count(distinct codigo_entidad) as entities, "
        "count(distinct ciudad_entidad) as cities, count(distinct codigo_principal_de_categoria) as unspsc",
        awarded_2024_2026,
    )
    paa = one(PAA_DATASET, "count(*) as items, count(distinct id_paa_encabezado) as plans", "annio >= 2026")
    return {
        "open_competitive_processes": int(open_now["n"]),
        "awarded_competitive_processes_2024_2026": int(awarded["processes"]),
        "distinct_entities_2024_2026": int(awarded["entities"]),
        "distinct_cities_2024_2026": int(awarded["cities"]),
        "distinct_unspsc_2024_2026": int(awarded["unspsc"]),
        "paa_items_2026_2027_all_versions": int(paa["items"]),
        "paa_plans_2026_2027_all_versions": int(paa["plans"]),
    }
