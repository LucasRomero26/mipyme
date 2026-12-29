from datetime import datetime
from decimal import ROUND_HALF_UP, Decimal
from html import escape
from urllib.parse import quote, urlencode

from mipyme_etl.alerts import AMOUNTS, Alert, Email, Lang, Profile
from mipyme_etl.open_processes import OpenProcess
from mipyme_etl.secop import BOGOTA
from mipyme_etl.stop_link import stop_links

MAX_PROCESSES = 10
# From how many days left a deadline looks urgent, as in web/src/components/results/result-list.tsx.
SOON_DAYS = 3

# The labels shared with the app are written as in web/src/i18n/dictionaries.ts.
TEXT = {
    "es": {
        "subject_one": "1 contrato nuevo de {category} en {region}",
        "subject": "{n} contratos nuevos de {category} en {region}",
        "title_one": "1 contrato nuevo para ti",
        "title": "{n} contratos nuevos para ti",
        "lead": "Nuevos en los datos abiertos del SECOP II para tu perfil: {profile}.",
        "newest": "Aquí están los {n} más recientes.",
        "your_category": "tu rubro",
        "whole_country": "todo el país",
        "up_to": "hasta {v}",
        "between": "{a} a {b}",
        "over": "más de {v}",
        "low_only": "solo poca competencia",
        "national": "Entidad nacional",
        "unnamed": "Proceso sin nombre",
        "minima_cuantia": "Mínima cuantía",
        "menor_cuantia": "Menor cuantía",
        "subasta_inversa": "Subasta inversa",
        "licitacion_publica": "Licitación pública",
        "concurso_meritos": "Concurso de méritos",
        "value_unknown": "Valor sin publicar",
        "closes_today": "Cierra hoy",
        "closes_tomorrow": "Cierra mañana",
        "closes_in": "Cierra en {n} días",
        "low": "Poca competencia",
        "some": "Competencia media",
        "high": "Mucha competencia",
        "insufficient": "Datos insuficientes",
        "detail": "Ver detalle",
        "see_all": "Ver todas mis oportunidades",
        "why": "Recibes este correo porque activaste las alertas en Oportunidades MiPymes.",
        "stop": "Dejar de recibir alertas",
        "edit": "Editar mi perfil",
        "source": "Fuente: Colombia Compra Eficiente – SECOP II, datos.gov.co.",
        "requirements": "Los requisitos para ofertar están en los pliegos de cada proceso.",
    },
    "en": {
        "subject_one": "1 new contract for {category} in {region}",
        "subject": "{n} new contracts for {category} in {region}",
        "title_one": "1 new contract for you",
        "title": "{n} new contracts for you",
        "lead": "New in SECOP II's open data for your profile: {profile}.",
        "newest": "Here are the {n} newest.",
        "your_category": "your category",
        "whole_country": "all of Colombia",
        "up_to": "up to {v}",
        "between": "{a} to {b}",
        "over": "over {v}",
        "low_only": "low competition only",
        "national": "National entity",
        "unnamed": "Unnamed process",
        "minima_cuantia": "Minimum amount",
        "menor_cuantia": "Abbreviated selection",
        "subasta_inversa": "Reverse auction",
        "licitacion_publica": "Public tender",
        "concurso_meritos": "Merit-based selection",
        "value_unknown": "Value not published",
        "closes_today": "Closes today",
        "closes_tomorrow": "Closes tomorrow",
        "closes_in": "Closes in {n} days",
        "low": "Low competition",
        "some": "Some competition",
        "high": "High competition",
        "insufficient": "Not enough data",
        "detail": "See details",
        "see_all": "See all my opportunities",
        "why": "You get this email because you turned alerts on in Oportunidades MiPymes.",
        "stop": "Stop alerts",
        "edit": "Edit my profile",
        "source": "Source: Colombia Compra Eficiente – SECOP II, datos.gov.co.",
        "requirements": "The requirements to bid are in each process's documents.",
    },
}


def write_email(
    alert: Alert,
    levels: dict[str, str],
    category_names: dict[str, dict[Lang, str]],
    site: str,
    secret: str,
    now: datetime,
) -> Email:
    """The alert in its profile's language.

    levels holds each entity's competition level by its code, and category_names each category's name by language.
    secret signs the link that stops the alerts.
    """
    profile = alert.profile
    text = TEXT[profile.lang]
    count = len(alert.processes)
    form = "_one" if count == 1 else ""
    category = _in_a_sentence(category_names.get(profile.category, {}).get(profile.lang) or text["your_category"])
    region = profile.region or text["whole_country"]
    filters = [category, region, _amount_label(profile), text["low_only"] if profile.low_only else None]
    lead = text["lead"].format(profile=" · ".join(filter(None, filters)))
    if count > MAX_PROCESSES:
        lead += " " + text["newest"].format(n=MAX_PROCESSES)
    base = site + ("" if profile.lang == "es" else "/en")
    stop = stop_links(profile, site, secret)
    parts = {
        "title": text["title" + form].format(n=count),
        "lead": lead,
        "items": [_item(p, levels, profile.lang, base, now) for p in alert.processes[:MAX_PROCESSES]],
        "search_url": base + "/buscar?" + _search(profile),
        "stop_url": stop.page,
        "profile_url": base + "/perfil",
    }
    return Email(
        subject=text["subject" + form].format(n=count, category=category, region=region),
        text=_plain(parts, text),
        html=_html(parts, text, profile.lang),
        unsubscribe_url=stop.one_click,
    )


def _in_a_sentence(name: str) -> str:
    """The name without its capital, unless it starts with an acronym."""
    return name if name[1:2].isupper() else name[:1].lower() + name[1:]


def _search(profile: Profile) -> str:
    """The profile as the search page's own address, which opens signed out too."""
    params = {"c": profile.category, "r": profile.region, "a": profile.amount}
    if profile.low_only:
        params["competencia"] = "poca"
    return urlencode({name: value for name, value in params.items() if value})


def _amount_label(profile: Profile) -> str | None:
    if not profile.amount:
        return None
    low, high = (_cop(v, profile.lang) if 0 < v < float("inf") else None for v in AMOUNTS[profile.amount])
    text = TEXT[profile.lang]
    if low and high:
        return text["between"].format(a=low, b=high)
    return text["up_to"].format(v=high) if high else text["over"].format(v=low)


def _cop(value: float, lang: Lang) -> str:
    """Pesos as the app's formatCop writes them: "$45 M", "COP 45M"."""
    if lang == "en":
        # The unit follows from the rounded number: 999,950 pesos are 1M, not 1000K.
        sizes = [(1e3, "K"), (1e6, "M"), (1e9, "B"), (1e12, "T")]
        amounts = [(_rounded(value / size, "0.1"), unit) for size, unit in sizes]
        number, unit = next((a for a in amounts if a[0] < 1000), amounts[-1])
        return f"COP {_trimmed(number)}{unit}"
    if value >= 1e12:
        return f"${_spanish(f'{_rounded(value / 1e12, "0.1"):,}')} billones"
    millions = value / 1e6
    return f"${_spanish(_trimmed(_rounded(millions, '0.1')) if value < 1e8 else f'{_rounded(millions, "1"):,}')} M"


def _rounded(number: float, step: str) -> Decimal:
    """Halves round up as in the browser, which works on the decimal a person reads and not on its binary value."""
    return Decimal(str(number)).quantize(Decimal(step), ROUND_HALF_UP)


def _trimmed(number: Decimal) -> str:
    return str(number).removesuffix(".0")


def _spanish(number: str) -> str:
    return number.translate(str.maketrans(",.", ".,"))


def _item(process: OpenProcess, levels: dict[str, str], lang: Lang, base: str, now: datetime) -> dict[str, str]:
    text = TEXT[lang]
    entity = process.entity
    if entity.national:
        place = text["national"]
    else:
        town = None if process.city == entity.department else process.city
        place = ", ".join(filter(None, [town, entity.department]))
    level = levels.get(entity.code, "insufficient")
    days = _days_left(process.deadline, now)
    return {
        "name": process.name or process.reference or text["unnamed"],
        "where": " · ".join(filter(None, [entity.name, place, text[process.method.value]])),
        "value": _cop(process.base_price, lang) if process.base_price else text["value_unknown"],
        "closes": _closes(days, text),
        "closes_colours": _SOON if days <= SOON_DAYS else _NEUTRAL,
        "level": level,
        "level_label": text[level],
        "url": f"{base}/proceso/{quote(process.id.replace('.', '-'), safe='')}",
    }


def _days_left(deadline: datetime, now: datetime) -> int:
    return (deadline.astimezone(BOGOTA).date() - now.astimezone(BOGOTA).date()).days


def _closes(days: int, text: dict[str, str]) -> str:
    if days <= 0:
        return text["closes_today"]
    return text["closes_tomorrow"] if days == 1 else text["closes_in"].format(n=days)


def _plain(parts: dict, text: dict[str, str]) -> str:
    items = [
        "\n".join([i["name"], i["where"], " · ".join([i["value"], i["closes"], i["level_label"]]), i["url"]])
        for i in parts["items"]
    ]
    return "\n\n".join(
        [
            parts["title"],
            parts["lead"],
            *items,
            f"{text['see_all']}: {parts['search_url']}",
            f"{text['why']}\n{text['stop']}: {parts['stop_url']}\n{text['edit']}: {parts['profile_url']}",
            f"{text['source']} {text['requirements']}",
        ]
    )


# Email clients drop style sheets, so every style is inline; the colours are the app's.
_PILL = "display:inline-block;margin:0 6px 6px 0;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:600"
_SOON = "background:#FBE4E2;color:#B3261E"
_NEUTRAL = "background:#F6F8FA;color:#2C3A47"
_LEVEL_COLOURS = {
    "low": "background:#FCF1DC;color:#8A5A00",
    "some": "background:#E3EEF7;color:#1F4E75",
    "high": _NEUTRAL,
    "insufficient": _NEUTRAL,
}
_LINK = "color:#2E74AE;font-weight:500"
_BUTTON = (
    "display:block;padding:11px 21px;border:1px solid #17212B;border-radius:999px;font-size:15px;font-weight:600;"
    "text-align:center;text-decoration:none"
)
_DARK_BUTTON = f"{_BUTTON};background:#17212B;color:#FFFFFF"
_LIGHT_BUTTON = f"{_BUTTON};background:#FFFFFF;color:#17212B"


def _html(parts: dict, text: dict[str, str], lang: Lang) -> str:
    items = "".join(_html_item(item, text) for item in parts["items"])
    font = "font-family:-apple-system,'Segoe UI',Roboto,Helvetica,Arial,sans-serif"
    return f"""<!doctype html>
<html lang="{lang}">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width">
<title>{escape(parts["title"])}</title>
</head>
<body style="margin:0;padding:24px 12px;background:#F6F8FA;color:#17212B;{font};line-height:1.5">
<div style="max-width:620px;margin:0 auto;background:#FFFFFF;border:1px solid #E3E8ED;border-radius:16px">
<div style="padding:26px 24px">
<h1 style="margin:0;font-size:22px;line-height:1.25">{escape(parts["title"])}</h1>
<p style="margin:6px 0 0;font-size:15px;color:#5B6B7A">{escape(parts["lead"])}</p>
{items}
<p style="margin:22px 0 0"><a href="{escape(parts["search_url"])}" style="{_LIGHT_BUTTON}">\
{escape(text["see_all"])}</a></p>
</div>
<div style="padding:18px 24px;border-top:1px solid #E3E8ED;font-size:12px;color:#5B6B7A;line-height:1.6">
{escape(text["why"])} <a href="{escape(parts["stop_url"])}" style="{_LINK}">{escape(text["stop"])}</a> · \
<a href="{escape(parts["profile_url"])}" style="{_LINK}">{escape(text["edit"])}</a><br>
{escape(text["source"])} {escape(text["requirements"])}
</div>
</div>
</body>
</html>
"""


def _html_item(item: dict[str, str], text: dict[str, str]) -> str:
    return f"""<div style="margin-top:16px;padding:16px 18px 18px;border:1px solid #E3E8ED;border-radius:14px">
<p style="margin:0;font-size:16px;font-weight:600;line-height:1.35">{escape(item["name"])}</p>
<p style="margin:4px 0 0;font-size:13px;color:#5B6B7A">{escape(item["where"])}</p>
<p style="margin:10px 0 0;font-size:14px"><b style="margin-right:10px">{escape(item["value"])}</b>\
<span style="{_PILL};{item["closes_colours"]}">{escape(item["closes"])}</span>\
<span style="{_PILL};{_LEVEL_COLOURS[item["level"]]}">{escape(item["level_label"])}</span></p>
<p style="margin:8px 0 0"><a href="{escape(item["url"])}" style="{_DARK_BUTTON}">{escape(text["detail"])}</a></p>
</div>
"""
